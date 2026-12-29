/**
 * SHA-256 that answers at once (the browser's own is async). For lists that ship inside the page but shouldn't be readable
 * there, like whose accounts are D.EV. It hides them from anyone reading the page; it isn't a lock. Pure + tested.
 * The Forge has the same file.
 */
const K = Array.from({ length: 311 }, (_, i) => i + 2)
  .filter((n) => Array.from({ length: n - 2 }, (_, i) => i + 2).every((d) => n % d))
  .slice(0, 64);
const frac = (x: number) => ((x - Math.floor(x)) * 2 ** 32) | 0;
const ROUND = K.map((p) => frac(Math.cbrt(p)));
const START = K.slice(0, 8).map((p) => frac(Math.sqrt(p)));
const rot = (x: number, n: number) => (x >>> n) | (x << (32 - n));

export function sha256(text: string): string {
  const said = new TextEncoder().encode(text);
  const b = new Uint8Array((((said.length + 8) >> 6) + 1) * 64);
  b.set(said);
  b[said.length] = 0x80;
  const v = new DataView(b.buffer);
  v.setUint32(b.length - 4, said.length * 8);
  const h = [...START];
  for (let at = 0; at < b.length; at += 64) {
    const w = Array.from({ length: 16 }, (_, i) => v.getInt32(at + i * 4));
    for (let i = 16; i < 64; i++) {
      const a = w[i - 15]!,
        z = w[i - 2]!;
      w[i] =
        (w[i - 16]! +
          w[i - 7]! +
          (rot(a, 7) ^ rot(a, 18) ^ (a >>> 3)) +
          (rot(z, 17) ^ rot(z, 19) ^ (z >>> 10))) |
        0;
    }
    let [a, c, d, e, f, g, i2, j] = h as [
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
    ];
    for (let i = 0; i < 64; i++) {
      const t1 =
        (j + (rot(f, 6) ^ rot(f, 11) ^ rot(f, 25)) + ((f & g) ^ (~f & i2)) + ROUND[i]! + w[i]!) | 0;
      const t2 = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & c) ^ (a & d) ^ (c & d))) | 0;
      [j, i2, g, f, e, d, c, a] = [i2, g, f, (e + t1) | 0, d, c, a, (t1 + t2) | 0];
    }
    [a, c, d, e, f, g, i2, j].forEach((x, i) => (h[i] = (h[i]! + x) | 0));
  }
  return h.map((x) => (x >>> 0).toString(16).padStart(8, "0")).join("");
}
