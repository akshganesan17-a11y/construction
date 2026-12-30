const NOTES = [500, 200, 100, 50, 20, 10];
/** Notes that make up every envelope exactly. Less than ten rupees is left over as coins. */
export function notes(amounts: number[]) {
  const n = new Map<number, number>(); let coins = 0;
  for (const a of amounts) { let left = a; for (const x of NOTES) { const k = Math.floor(left / (x * 100)); if (k) n.set(x, (n.get(x) ?? 0) + k); left -= k * x * 100; } coins += left; }
  return { notes: NOTES.filter((x) => n.has(x)).map((x) => ({ note: x, count: n.get(x)! })), coins };
}
