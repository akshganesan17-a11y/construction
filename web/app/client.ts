/** One key per form: sending the same form twice saves it once. */
export const newKey = () => Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 12);

/** Turns a recording into a plain 16 kHz WAV, the one format every speech service accepts. */
export async function toWav(rec: Blob): Promise<File> {
  const ctx = new AudioContext(), sound = await ctx.decodeAudioData(await rec.arrayBuffer()).finally(() => ctx.close()), rate = 16000;
  const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(sound.duration * rate)), rate), src = off.createBufferSource();
  src.buffer = sound; src.connect(off.destination); src.start();
  const s = (await off.startRendering()).getChannelData(0), v = new DataView(new ArrayBuffer(44 + s.length * 2)), put = (at: number, t: string) => [...t].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  put(0, "RIFF"); v.setUint32(4, 36 + s.length * 2, true); put(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); put(36, "data"); v.setUint32(40, s.length * 2, true);
  s.forEach((x, i) => v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x)) * 32767, true));
  return new File([v.buffer], "voice.wav", { type: "audio/wav" });
}

/** Shrinks a phone photo to a small JPEG, which also drops its location data. */
export async function shrink(file: File): Promise<Blob> {
  const img = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => { throw new Error("That photo could not be read. Try another one."); });
  const scale = Math.min(1, 1400 / Math.max(img.width, img.height)), c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.width * scale)); c.height = Math.max(1, Math.round(img.height * scale));
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
  const b = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.65));
  if (!b) throw new Error("That photo could not be read. Try another one.");
  return b;
}
