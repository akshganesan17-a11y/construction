/** Money is always whole paise. */
export function parsePaise(input: unknown): number | null {
  if (typeof input === "number") return Number.isFinite(input) ? Math.round(input * 100) : null;
  let s = String(input ?? "").replace(/₹|INR|Rs\.?/gi, "").replace(/[\s,]/g, "");
  if (!s || s === "-") return null;
  let sign = 1;
  const suffix = s.match(/\(?(CR|DR)\.?\)?$/i);
  if (suffix) { if (/^DR/i.test(suffix[1])) sign = -1; s = s.slice(0, -suffix[0].length); }
  if (/^\(.*\)$/.test(s)) { sign = -1; s = s.slice(1, -1); }
  const m = s.match(/^([+-]?)(\d*)(?:\.(\d*))?$/);
  if (!m || (!m[2] && !m[3])) return null;
  const frac = m[3] ?? "";
  if (/[1-9]/.test(frac.slice(2))) return null;
  if (m[1] === "-") sign = -1;
  const paise = Number(m[2] || 0) * 100 + Number(frac.slice(0, 2).padEnd(2, "0"));
  return Number.isSafeInteger(paise) ? (paise === 0 ? 0 : sign * paise) : null;
}

export function inr(paise: number): string {
  const whole = paise % 100 === 0;
  return (paise < 0 ? "−" : "") + "₹" + (Math.abs(paise) / 100).toLocaleString("en-IN", {
    minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2,
  });
}
