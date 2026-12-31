// Compare the Blood orbit with a plain BigInt implementation, for every family and size.
import { readFileSync } from 'node:fs';
const e = new WebAssembly.Instance(new WebAssembly.Module(readFileSync(new URL('../engine.wasm', import.meta.url)))).exports;
e.__wasm_call_ctors();
const abs = v => v < 0n ? -v : v;
export function run(fam, n, v, max) {
  const inp = e.blood_alloc(n * 16, 16) >>> 0, out = e.blood_alloc(max * 16, 16) >>> 0;
  const u = new Uint32Array(e.memory.buffer, inp, n * 4);
  v.forEach((b, k) => { b = BigInt.asUintN(32 * n, b); for (let i = 0; i < n; i++) { u[k * n + i] = Number(b & 0xffffffffn); b >>= 32n; } });
  const c = e.orbit(fam, inp, n, inp + 4 * n, n, inp + 8 * n, n, inp + 12 * n, n, out, max * 4) >>> 0;
  const r = new Float32Array(e.memory.buffer, out, c * 4).slice();
  e.blood_free(out, max * 16); e.blood_free(inp, n * 16);
  return r;
}
let worst = 0, points = 0;
for (const n of [2, 3, 5, 12, 34]) for (let fam = 0; fam < 5; fam++) for (let trial = 0; trial < 12; trial++) {
  const F = BigInt(32 * (n - 1)), rnd = s => { let b = 0n; for (let i = 0; i < n; i++) b = (b << 32n) | BigInt(Math.floor(Math.random() * 2 ** 32)); return (b >> 32n) * BigInt(Math.round(s * 1000)) / 1000n * (Math.random() < .5 ? -1n : 1n); };
  let v = [rnd(.4), rnd(.4), rnd(.5), rnd(.5)], [x, y, cx, cy] = v, m = (a, b) => { const p = abs(a) * abs(b) >> F; return (a < 0n) !== (b < 0n) ? -p : p; };
  const r = run(fam, n, v, 60);
  for (let i = 0; i < r.length / 4; i++) {
    const ax = Number(x) / 2 ** Number(F < 900n ? F : 0n), S = 2 ** r[i * 4 + 2];
    const f = b => F > 60n ? Number(b >> (F - 60n)) / 2 ** 60 : Number(b) / 2 ** Number(F);
    const err = Math.hypot(r[i * 4] * S - f(x), r[i * 4 + 1] * S - f(y)) / Math.max(1e-9, Math.hypot(f(x), f(y)));
    if (i < 12) { worst = Math.max(worst, err); points++; }
    const xx = m(x, x), yy = m(y, y), xy = 2n * m(x, y);
    if (fam === 3) [x, y] = [m(x, xx - 3n * yy), m(y, 3n * xx - yy)];
    else [x, y] = [fam === 4 ? abs(xx - yy) : xx - yy, fam === 1 ? abs(xy) : fam === 2 ? -xy : xy];
    x += cx; y += cy;
  }
}
console.log(`compared ${points} points, worst relative error ${worst.toExponential(2)}`);
const N = 34, half = 1n << BigInt(32 * 33); const t = performance.now(); const r = run(0, N, [0n, 0n, -half, half / (1n << 40n)], 20000);
console.log(`${r.length / 4} points at 1056 bits: ${(performance.now() - t).toFixed(0)} ms`);
if (worst > 1e-6) process.exit(1);
