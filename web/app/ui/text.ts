const KEEP = /^(GST|TDS|EMI|ATM|UPI|NEFT|IMPS|RTGS|LLP|PVT)$/;
/** Banks print names in capitals; ordinary case is easier to read. */
export const nice = (s: string) => (s === s.toUpperCase() ? s.replace(/[A-Z]+/g, (w) => (KEEP.test(w) || w.length < 2 ? w : w[0] + w.slice(1).toLowerCase())) : s);
export const shortDay = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
export const count = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;
export const join = (...x: (string | false | null | undefined)[]) => x.filter(Boolean).join(" · ");
/** Opens WhatsApp with the text ready. The person picks who gets it. */
export const share = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;
