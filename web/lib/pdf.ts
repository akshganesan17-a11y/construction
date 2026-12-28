import { readAlert } from "./alert";
import { extractTextItems, getDocumentProxy } from "unpdf";
import { detectMapping, parseDate, StatementError } from "./statement";

type Word = { x: number; end: number; y: number; h: number; text: string };

/**
 * Rebuilds the statement table from where words sit on the page. The result still goes through the
 * running-balance check, so a misread amount is refused, not imported.
 */
export async function readPdf(data: Uint8Array, password?: string): Promise<string[][]> {
  let pages: Word[][];
  try {
    const doc = await getDocumentProxy(data.slice(), { password: password || undefined, isEvalSupported: false } as any);
    if (doc.numPages > 150) throw new StatementError("This PDF is too long. Upload a shorter period.");
    const { items } = await extractTextItems(doc);
    pages = items.map((p) => p.filter((i) => i.str.trim()).map((i) => ({ x: i.x, end: i.x + i.width, y: i.y, h: i.height || i.fontSize || 8, text: i.str.trim() })));
  } catch (e) {
    if (e instanceof StatementError) throw e;
    if ((e as Error)?.name === "PasswordException" || /password/i.test(String(e)))
      throw new StatementError(password ? "That PDF password is not right." : "This PDF has a password. Enter it below and try again.");
    throw new StatementError("This PDF could not be read. Download the Excel or CSV version from your bank.");
  }
  if (!pages.some((p) => p.length)) throw new StatementError("This PDF is a scanned picture, so it cannot be read. Download the statement from your bank's website.");

  const lines = pages.flatMap((words, page) => {
    const rows: { page: number; y: number; h: number; words: Word[] }[] = [];
    for (const w of [...words].sort((a, b) => b.y - a.y || a.x - b.x)) {
      const last = rows.at(-1);
      if (last && Math.abs(last.y - w.y) <= Math.max(2, w.h * 0.35)) last.words.push(w); else rows.push({ page, y: w.y, h: w.h, words: [w] });
    }
    // Words of one cell sit close together; a wide gap starts another column.
    return rows.map((r) => {
      const cells: Word[] = [];
      for (const w of r.words.sort((a, b) => a.x - b.x)) {
        const last = cells.at(-1);
        if (last && w.x - last.end < r.h * 0.9) { last.text += (w.x - last.end > r.h * 0.12 ? " " : "") + w.text; last.end = Math.max(last.end, w.end); } else cells.push({ ...w });
      }
      return { ...r, cells };
    });
  });

  // The column names may be on one line, or wrapped over two or three.
  let head: Word[] | undefined, start = 0;
  for (let i = 0; i < lines.length && !head; i++) for (const span of [1, 2, 3]) {
    const block = lines.slice(i, i + span);
    if (block.length < span || block.some((l) => l.page !== lines[i].page || l.cells.some((c) => parseDate(c.text)))) break;
    const cols: Word[] = [];
    for (const c of block.flatMap((l) => l.cells)) {
      const over = cols.find((k) => c.x < k.end && c.end > k.x);
      if (over) { over.text += " " + c.text; over.x = Math.min(over.x, c.x); over.end = Math.max(over.end, c.end); } else cols.push({ ...c });
    }
    cols.sort((a, b) => a.x - b.x);
    const m = detectMapping([cols.map((c) => c.text)]);
    if (m && m.balance !== undefined) { head = cols; start = i + span; break; }
  }
  // People export one alert email as a PDF and try it here.
  if (!head && readAlert(lines.map((l) => l.cells.map((c) => c.text).join(" ")).join(" "), new Date(), true).kind === "payment")
    throw new StatementError("This is an email about one payment, not a statement. Copy its text, then open Bank emails and choose Paste an email.");
  if (!head) throw new StatementError("The transaction table was not found in this PDF. Download the Excel or CSV version from your bank.");
  const map = detectMapping([head.map((c) => c.text)])!, cols = head;
  const isText = new Set([map.description, map.ref]), title = new Set(cols.map((c) => c.text));

  const column = (w: Word) => {
    const money = /^[₹(+-]?\s*[\d,]*\.?\d+\)?\s*(cr|dr)?\.?$/i.test(w.text);
    let best = 0, score = Infinity;
    cols.forEach((c, i) => {
      if (!money && !isText.has(i) && i !== map.date && i !== map.type && parseDate(w.text) === null) return;
      const gap = Math.max(c.x - w.end, w.x - c.end, 0);
      const s = gap * 1000 + Math.min(Math.abs(c.end - w.end), Math.abs(c.x - w.x));
      if (s < score) { score = s; best = i; }
    });
    return best;
  };
  const grid: string[][] = [cols.map((c) => c.text)];
  let prev: (typeof lines)[number] | null = null;
  for (const line of lines.slice(start)) {
    if (line.cells.filter((c) => title.has(c.text)).length >= Math.min(3, cols.length)) { prev = null; continue; } // repeated heading
    const row = cols.map(() => "");
    for (const c of line.cells) { const k = column(c); row[k] = row[k] ? row[k] + " " + c.text : c.text; }
    if (parseDate(row[map.date])) { grid.push(row); prev = line; continue; }
    // A line with only description text directly under a transaction belongs to it.
    const onlyText = row.every((t, i) => !t || isText.has(i));
    if (prev && grid.length > 1 && onlyText && row[map.description] && line.page === prev.page && prev.y - line.y < line.h * 2.2) {
      grid[grid.length - 1][map.description] += " " + row[map.description]; prev = line;
    } else prev = null;
  }
  return grid;
}
