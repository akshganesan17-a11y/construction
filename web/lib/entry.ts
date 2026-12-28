/** Turns "Site A ku cement ku 42,000 pay panniten" into a draft. Always shown for checking before it is saved. */
export type Draft = { amount: number | null; category: string | null; siteId: number | null; note: string };

const N: Record<string, number> = {};
const put = (v: number, words: string) => words.split(" ").forEach((w) => (N[w] = v));
put(1, "one onnu oru ek ஒன்று ஒரு एक"); put(2, "two rendu randu do irandu இரண்டு ரெண்டு दो"); put(3, "three moonu munu teen மூன்று மூணு तीन");
put(4, "four naalu nalu char chaar நான்கு நாலு चार"); put(5, "five anju ainthu paanch panch ஐந்து அஞ்சு पांच पाँच"); put(6, "six aaru chhe che ஆறு छह"); put(7, "seven ezhu elu saat ஏழு सात");
put(8, "eight ettu aath எட்டு आठ"); put(9, "nine ombathu onbadhu nau ஒன்பது नौ"); put(10, "ten pathu patthu das பத்து दस"); put(11, "eleven gyarah ग्यारह"); put(12, "twelve pannendu barah பன்னிரண்டு बारह");
put(13, "thirteen"); put(14, "fourteen"); put(15, "fifteen pathinanju pandrah பதினைந்து पंद्रह"); put(16, "sixteen"); put(17, "seventeen"); put(18, "eighteen"); put(19, "nineteen");
put(20, "twenty iruvathu irubathu bees இருபது बीस"); put(25, "pachees irubathanju पच्चीस"); put(30, "thirty muppathu tees முப்பது तीस"); put(40, "forty fourty naapathu chalis chaalis நாற்பது चालीस");
put(50, "fifty ambathu aimbathu pachas ஐம்பது पचास"); put(60, "sixty arubathu saath அறுபது साठ"); put(70, "seventy ezhubathu sattar எழுபது सत्तर"); put(80, "eighty enbathu assi எண்பது अस्सी"); put(90, "ninety thonnooru nabbe தொண்ணூறு नब्बे");
const M: Record<string, number> = {};
for (const w of "hundred nooru nuru sau நூறு सौ".split(" ")) M[w] = 100;
for (const w of "k thousand aayiram ayiram ayram hazaar hazar ஆயிரம் हजार हज़ार".split(" ")) M[w] = 1000;
for (const w of "lakh lakhs lac lacs latcham latsam laksham லட்சம் இலட்சம் लाख".split(" ")) M[w] = 1e5;
// Tamil joins the number to "thousand".
const JOINED: Record<string, number> = {
  rendayiram: 2000, moovayiram: 3000, naalayiram: 4000, aiyayiram: 5000, anjayiram: 5000, aarayiram: 6000, ezhayiram: 7000, ezhaayiram: 7000, elayiram: 7000, ettayiram: 8000, ettaayiram: 8000, pathayiram: 10000, pathaayiram: 10000, irubathayiram: 20000, ambathayiram: 50000,
  இரண்டாயிரம்: 2000, ரெண்டாயிரம்: 2000, மூவாயிரம்: 3000, மூன்றாயிரம்: 3000, நாலாயிரம்: 4000, நான்காயிரம்: 4000, ஐயாயிரம்: 5000, அஞ்சாயிரம்: 5000, ஆறாயிரம்: 6000, ஏழாயிரம்: 7000, எட்டாயிரம்: 8000, பத்தாயிரம்: 10000, இருபதாயிரம்: 20000, ஐம்பதாயிரம்: 50000,
};
const WORDS: [string, RegExp][] = [
  ["labour", /\b(labou?rs?|wages?|salary|coolie|kooli|cooli|majdoor|mazdoor|mason|helper|kothanar|sambalam)\b|கூலி|சம்பளம்|கொத்தனார்|मजदूर/i],
  ["subcontractor", /\b(sub ?contract\w*|electrician|plumber|carpenter|painter|contractor)\b/i],
  ["material", /\b(cement|steel|sand|manal|bricks?|sengal|jalli|tiles?|paints?|wood|ply|plywood|pipes?|wires?|rods?|kambi|nails?|glass|fittings?|hardware|material)\b|சிமெண்ட்|சிமென்ட்|மணல்|செங்கல்|கம்பி|सीमेंट|रेत|ईंट/i],
  ["site_other", /\b(auto|transport|lorry|tempo|diesel|petrol|tea|food|lunch|rent|loading|unloading|courier)\b|டீ|சாப்பாடு|டீசல்|வாடகை/i],
];

export function findAmounts(text: string): number[] {
  const t = text.toLowerCase().replace(/(\d),(?=\d)/g, "$1").replace(/(\d)([a-z]+)/g, "$1 $2").replace(/₹/g, " ₹ ").replace(/([^\s\d])\.|\.(?=\s|$)/g, "$1 ").split(/[\s,!?;:()\/-]+/).filter(Boolean);
  const found: { v: number; marked: boolean }[] = [];
  for (let i = 0; i < t.length; ) {
    let total = 0, part = 0, any = false; const from = i;
    for (; i < t.length; i++) {
      const w = t[i].replace(/(க்கு|ukku|ku)$/, "") in { ...N, ...M, ...JOINED } ? t[i].replace(/(க்கு|ukku|ku)$/, "") : t[i];
      if (/^\d+(\.\d+)?$/.test(w)) { if (any && part) break; part += Number(w); }
      else if (w in JOINED) total += JOINED[w];
      else if (w in M) { if (!any && w === "k") break; if (M[w] === 100) part = (part || 1) * 100; else { total += (part || 1) * M[w]; part = 0; } }
      else if (w in N) { if (!any && (w === "do" || w === "che" || w === "oru" || w === "one")) { if (!(t[i + 1] in M)) break; } part += N[w]; }
      else if (any && (w === "and" || w === "rs")) continue;
      else break;
      any = true;
    }
    if (any) found.push({ v: Math.round((total + part) * 100), marked: /^(₹|rs|rupees?|inr|roobai|rubai|ரூபாய்|रुपये)$/.test(t[from - 1] ?? "") || /^(₹|rs|rupees?|roobai|rubai|ரூபாய்|रुपये|रुपए)/.test(t[i] ?? "") });
    else i++;
  }
  return found.filter((f) => f.v > 0).sort((a, b) => Number(b.marked) - Number(a.marked) || b.v - a.v).map((f) => f.v);
}

const flat = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
export function findSite(text: string, sites: { id: number; name: string }[]): number | null {
  const t = ` ${flat(text)} `;
  const scored = sites.map((s) => {
    const name = flat(s.name), words = name.split(" ").filter((w) => w.length > 3 && !["site", "house", "villa", "flat", "flats", "office", "building", "home"].includes(w));
    return { id: s.id, score: t.includes(` ${name} `) ? 100 : words.filter((w) => t.includes(` ${w}`)).length };
  }).filter((s) => s.score).sort((a, b) => b.score - a.score);
  return scored.length && scored[0].score !== scored[1]?.score ? scored[0].id : null;
}

export function readEntry(text: string, sites: { id: number; name: string }[]): Draft {
  const siteId = findSite(text, sites), name = sites.find((s) => s.id === siteId)?.name;
  // A number in the site's own name ("Plot 12") is not money.
  const rest = name ? text.replace(new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"), " ") : text;
  return { amount: findAmounts(rest)[0] ?? null, category: WORDS.find(([, re]) => re.test(text))?.[0] ?? null, siteId, note: text.trim().slice(0, 200) };
}
