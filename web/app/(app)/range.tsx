export function valid(s: unknown): s is string { return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s); }
export const shift = (iso: string, days: number) => new Date(Date.parse(iso) + days * 864e5).toISOString().slice(0, 10);
export function range(q: { from?: unknown; to?: unknown }, last: string | null, days: number) {
  const end = last ?? new Date().toISOString().slice(0, 10);
  let to = valid(q.to) ? q.to : end, from = valid(q.from) ? q.from : shift(to, 1 - days);
  if (from > to) [from, to] = [to, from];
  return { from, to };
}
