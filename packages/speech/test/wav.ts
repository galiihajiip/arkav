import { readFileSync } from "node:fs";
/** Minimal 16-bit PCM WAV reader for tests (walks chunks; mono or first channel). */
export function readWav(path: string | URL): { x: Float32Array; sr: number } {
  const b = readFileSync(path);
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let off = 12, sr = 16000, ch = 1, data: [number, number] | null = null;
  while (off + 8 <= b.length) {
    const id = b.toString("ascii", off, off + 4), size = dv.getUint32(off + 4, true);
    if (id === "fmt ") { ch = dv.getUint16(off + 10, true); sr = dv.getUint32(off + 12, true); }
    if (id === "data") data = [off + 8, size];
    off += 8 + size + (size & 1);
  }
  if (!data) throw new Error("no data chunk");
  const n = Math.floor(data[1] / 2 / ch);
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = dv.getInt16(data[0] + i * 2 * ch, true) / 32768;
  return { x, sr };
}
