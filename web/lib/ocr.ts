import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { decode } from "jpeg-js";
import type { InferenceSession, Tensor } from "onnxruntime-web";

/** One piece of printed or written text. `x`, `y` are its middle; `angle` is its slope in radians. */
export type Piece = { text: string; sure: number; x: number; y: number; w: number; h: number; angle: number };
type Picture = { width: number; height: number; data: Uint8Array };
type P = [number, number];
const load = async () => {
  const ort = await import("onnxruntime-web/wasm"), dir = join(process.cwd(), "ocr");
  ort.env.wasm.numThreads = 1; ort.env.logLevel = "error";
  const open = async (n: string) => ort.InferenceSession.create(await readFile(join(dir, n + ".onnx")), { logSeverityLevel: 3 });
  const [find, en, ta, letters] = [await open("find"), await open("en"), await open("ta"), JSON.parse(await readFile(join(dir, "letters.json"), "utf8")) as Record<"en" | "ta", string[]>];
  return { find, read: [{ model: en, letters: letters.en }, { model: ta, letters: letters.ta }], tensor: (d: Float32Array, dims: number[]) => new ort.Tensor("float32", d, dims) };
};
let ready: ReturnType<typeof load> | null = null, line: Promise<unknown> = Promise.resolve();
const run = async (m: InferenceSession, x: Tensor) => Object.values(await m.run({ [m.inputNames[0]]: x }))[0] as Tensor;

/** Colour at a point between pixels, blue first, as the models expect. */
function at(p: Picture, x: number, y: number, c: number) {
  x = Math.min(p.width - 1.001, Math.max(0, x)); y = Math.min(p.height - 1.001, Math.max(0, y));
  const i = x | 0, j = y | 0, u = x - i, v = y - j, k = (j * p.width + i) * 4 + 2 - c, d = p.data, r = p.width * 4;
  return (d[k] * (1 - u) + d[k + 4] * u) * (1 - v) + (d[k + r] * (1 - u) + d[k + r + 4] * u) * v;
}
/** The smallest tilted box around some points. */
function box(pts: P[]) {
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const side = (l: P[]) => { const o: P[] = []; for (const p of l) { while (o.length > 1 && (o.at(-1)![0] - o.at(-2)![0]) * (p[1] - o.at(-2)![1]) - (o.at(-1)![1] - o.at(-2)![1]) * (p[0] - o.at(-2)![0]) <= 0) o.pop(); o.push(p); } o.pop(); return o; };
  const hull = [...side(pts), ...side([...pts].reverse())];
  let best = { area: Infinity, x: 0, y: 0, w: 0, h: 0, angle: 0 };
  hull.forEach((p, i) => {
    const q = hull[(i + 1) % hull.length], t = Math.atan2(q[1] - p[1], q[0] - p[0]), c = Math.cos(t), s = Math.sin(t);
    let a = Infinity, b = -Infinity, e = Infinity, f = -Infinity;
    for (const [x, y] of hull) { const u = x * c + y * s, v = y * c - x * s; if (u < a) a = u; if (u > b) b = u; if (v < e) e = v; if (v > f) f = v; }
    const w = b - a + 1, h = f - e + 1;
    if (w * h < best.area) { const u = (a + b) / 2, v = (e + f) / 2; best = { area: w * h, x: u * c - v * s, y: u * s + v * c, w, h, angle: t }; }
  });
  let { angle, w, h } = best;
  while (angle > Math.PI / 4) { angle -= Math.PI / 2; [w, h] = [h, w]; }
  while (angle <= -Math.PI / 4) { angle += Math.PI / 2; [w, h] = [h, w]; }
  return { x: best.x, y: best.y, w, h, angle };
}
async function boxes(m: Awaited<ReturnType<typeof load>>, p: Picture) {
  const k = Math.min(1, 1280 / Math.max(p.width, p.height)), W = Math.max(32, Math.round((p.width * k) / 32) * 32), H = Math.max(32, Math.round((p.height * k) / 32) * 32), sx = p.width / W, sy = p.height / H;
  const x = new Float32Array(3 * W * H), mean = [0.485, 0.456, 0.406], std = [0.229, 0.224, 0.225];
  for (let c = 0; c < 3; c++) for (let j = 0, i = c * W * H; j < H; j++) for (let l = 0; l < W; l++, i++) x[i] = (at(p, (l + 0.5) * sx - 0.5, (j + 0.5) * sy - 0.5, c) / 255 - mean[c]) / std[c];
  const map = (await run(m.find, m.tensor(x, [1, 3, H, W]))).data as Float32Array, seen = new Uint8Array(W * H), out: Omit<Piece, "text" | "sure">[] = [];
  for (let i = 0; i < map.length; i++) {
    if (seen[i] || map[i] <= 0.3) continue;
    const todo = [i], pts: P[] = []; let sum = 0; seen[i] = 1;
    while (todo.length) {
      const q = todo.pop()!, a = q % W, b = (q / W) | 0; pts.push([a, b]); sum += map[q];
      for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) { const u = a + dx, v = b + dy, n = v * W + u; if (u >= 0 && v >= 0 && u < W && v < H && !seen[n] && map[n] > 0.3) { seen[n] = 1; todo.push(n); } }
    }
    if (pts.length < 12 || sum / pts.length < 0.55) continue;
    const r = box(pts), grow = (r.w * r.h * 1.5) / (r.w + r.h); // the model marks the core of a line; this widens it to the whole letters
    out.push({ x: r.x * sx, y: r.y * sy, w: (r.w + grow) * sx, h: (r.h + grow) * sy, angle: r.angle });
  }
  return out.slice(0, 250);
}
async function letters(m: Awaited<ReturnType<typeof load>>, p: Picture, b: Omit<Piece, "text" | "sure">) {
  const H = 48, W = Math.max(16, Math.min(2400, Math.round((b.w / b.h) * H))), x = new Float32Array(3 * W * H), c = Math.cos(b.angle), s = Math.sin(b.angle), step = b.h / H, n = Math.max(1, Math.min(3, Math.round(step)));
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) for (let k = 0; k < 3; k++) {
    let v = 0;
    for (let e = 0; e < n; e++) for (let f = 0; f < n; f++) { const u = ((i + (f + 0.5) / n) / W - 0.5) * b.w, t = ((j + (e + 0.5) / n) / H - 0.5) * b.h; v += at(p, b.x + u * c - t * s, b.y + u * s + t * c, k); }
    x[k * W * H + j * W + i] = v / (n * n) / 127.5 - 1;
  }
  let best = { text: "", sure: 0 };
  for (const { model, letters } of m.read) {
    const r = await run(model, m.tensor(x, [1, 3, H, W])), d = r.data as Float32Array, [, T, C] = r.dims;
    let text = "", sum = 0, count = 0, last = 0;
    for (let t = 0; t < T; t++) { let q = 0; for (let k = 1; k < C; k++) if (d[t * C + k] > d[t * C + q]) q = k; if (q && q !== last) { text += q <= letters.length ? letters[q - 1] : " "; sum += d[t * C + q]; count++; } last = q; }
    const sure = count ? sum / count : 0;
    if (sure > best.sure) best = { text: text.replace(/\s+/g, " ").trim(), sure };
    if (best.sure > 0.93) break; // clearly English or numbers
  }
  return best;
}
/** Every piece of text in a JPEG photo, in English or Tamil. One photo at a time, to keep memory small. */
export function readPhoto(jpeg: Uint8Array): Promise<Piece[]> {
  const job = line.then(async () => {
    const p = decode(jpeg, { useTArray: true, maxResolutionInMP: 12, maxMemoryUsageInMB: 256 }), m = await (ready ??= load().catch((e) => { ready = null; throw e; })), out: Piece[] = [];
    for (const b of await boxes(m, p)) { const r = await letters(m, p, b); if (r.text && r.sure > 0.5) out.push({ ...b, ...r }); }
    return out;
  });
  line = job.catch(() => {});
  return job;
}
