/** One key per form: sending the same form twice saves it once. */
export const newKey = () => Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 12);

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
