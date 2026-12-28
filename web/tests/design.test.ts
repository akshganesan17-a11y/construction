import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { BG, LEAVE_MS } from "../app/ui/theme";
// Keeps the screens inside DESIGN.md. If this fails, use a token or a shared component; do not loosen the test.
const root = join(import.meta.dirname, "../app"), read = (f: string) => readFileSync(join(root, f), "utf8");
const files = (readdirSync(root, { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f));
const css = read("globals.css").replace(/\/\*[\s\S]*?\*\//g, ""), tokens = read("tokens.css");
const themes = tokens.split("@media (prefers-color-scheme:dark)").map((t) => Object.fromEntries([...t.matchAll(/--([\w-]+):(#[0-9a-f]{6})\b(?![0-9a-f])/g)].map((m) => [m[1], m[2]])));

test("styles use tokens only", () => {
  const rules = css.replace(/@media[^{]+/g, "");
  expect(rules.match(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/gi)).toBeNull();
  expect(rules.match(/[\d.]+(px|rem|em)\b/g)).toBeNull();
  for (const [, v] of rules.matchAll(/font-size:([^;}]+)/g)) expect(v).toMatch(/^var\(--/);
  for (const [, v] of rules.matchAll(/font-weight:([^;}]+)/g)) expect(v.trim()).toMatch(/^(var\(--(medium|bold)\)|400)$/);
  const known = new Set([...tokens.matchAll(/--([\w-]+):/g)].map((m) => m[1]).concat("fill"));
  for (const [, v] of css.matchAll(/var\(--([\w-]+)/g)) expect(known, v).toContain(v);
});
test("screens use shared components, not one-off styles", () => {
  for (const f of files) {
    const s = read(f);
    if (f !== "ui/theme.ts" && f !== "client.ts") expect(s.match(/#[0-9a-f]{6}\b/gi), f).toBeNull();
    if (f !== "ui/basics.tsx") expect(s, f).not.toMatch(/style=\{/);
    expect(s, f).not.toMatch(/window\.(confirm|alert|prompt)|\p{Extended_Pictographic}/u);
    if (!f.startsWith("ui/")) expect(s.replace(/<button type="button" (className="(round|btn|row)|className=\{"btn"|key=\{k\} aria-pressed)/g, ""), f + " has its own button").not.toMatch(/<button/);
  }
});
test("text meets WCAG AA in both themes", () => {
  const lum = (h: string) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  const text = [["ink", "bg"], ["ink", "surface"], ["ink", "raised"], ["ink", "line"], ["soft", "bg"], ["soft", "surface"], ["primary", "bg"], ["primary", "raised"], ["primary", "tint"], ["primary", "surface"], ["ink", "tint"], ["on-primary", "primary"], ["on-primary", "primary-press"], ["success", "bg"], ["success", "success-bg"], ["warning", "warning-bg"], ["error", "error-bg"], ["bg", "error"], ["bg", "ink"], ["ink", "warning-bg"]];
  for (const t of themes) {
    for (const [a, b] of text) expect(ratio(t[a], t[b]), `${a} on ${b}`).toBeGreaterThanOrEqual(4.5);
    for (const b of ["bg", "raised"]) expect(ratio(t.border, t[b]), `border on ${b}`).toBeGreaterThanOrEqual(3);
  }
});
test("values repeated in code match the tokens", () => {
  expect([BG.light, BG.dark]).toEqual(themes.map((t) => t.bg));
  expect(tokens).toContain(`--normal:${LEAVE_MS}ms`);
});
