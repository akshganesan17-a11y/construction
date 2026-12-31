/** Suggestions for single-material invoices, effective 22 Sep 2025. Verify classification with the supplier.
 * https://comtax.wb.gov.in/GST/GST_PPU/CONSOLIDATED%20GST%20RATE%20CHART%20OF%20GOODS_20260416.pdf */
export const catalogue = [
  ["Cement", "2523", "bags", 18, "சிமெண்ட்"],
  ["Natural sand", "2505", "cft", 5, "இயற்கை மணல்"],
  ["Concrete aggregate", "2517", "cft", 5, "ஜல்லி"],
  ["Ceramic tiles", "6907", "sq ft", 18, "பீங்கான் ஓடுகள்"],
  ["Plastic pipes", "3917", "metres", 18, "பிளாஸ்டிக் குழாய்"],
  ["Solvent-based polymer paint", "3208", "litres", 18, "கரைப்பான் வண்ணப்பூச்சு"],
  ["Water-based polymer paint", "3209", "litres", 18, "நீர் சார்ந்த வண்ணப்பூச்சு"],
  ["Glazing putty", "3214", "kg", 18, "கண்ணாடி புட்டி"],
  ["Plywood", "4412", "sq ft", 18, "ஒட்டுப்பலகை"],
  ["Concrete articles", "6810", "pieces", 18, "கான்கிரீட் பொருட்கள்"],
  ["Float glass", "7005", "sq ft", 18, "தட்டைக் கண்ணாடி"],
  ["Safety glass", "7007", "sq ft", 18, "பாதுகாப்புக் கண்ணாடி"],
  ["Structural steel frames", "7308", "kg", 18, "எஃகு சட்டங்கள்"],
  ["Steel bolts and nuts", "7318", "pieces", 18, "எஃகு போல்ட் மற்றும் நட்டு"],
  ["Steel sanitary ware", "7324", "pieces", 18, "எஃகு சுகாதாரப் பொருட்கள்"],
  ["Aluminium profiles", "7604", "metres", 18, "அலுமினியப் பட்டை"],
  ["Taps and valves", "8481", "pieces", 18, "குழாய்கள் மற்றும் வால்வுகள்"],
  ["Electrical switches under 1 kV", "8536", "pieces", 18, "மின் சுவிட்சுகள்"],
  ["Insulated copper wire", "8544", "metres", 18, "மின்கம்பி"],
] as const;

export function includedTax(gross: number, rate: number) {
  if (!Number.isSafeInteger(gross) || gross <= 0 || gross > 1e12 || !Number.isInteger(rate) || rate < 0 || rate > 100)
    return null;
  return Math.round((gross * rate) / (100 + rate));
}
