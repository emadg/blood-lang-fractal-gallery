// Newton's method at 1200 bits: spiral centres (Misiurewicz points) and tiny Mandelbrot copies.
const P = 1200n, one = 1n << P, D = 2 ** 60;
const fx = d => BigInt(Math.round(d * D)) << (P - 60n), num = b => Number(b >> (P - 60n)) / D;
const mul = (a, b) => [(a[0] * b[0] - a[1] * b[1]) >> P, (a[0] * b[1] + a[1] * b[0]) >> P];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const div = (a, b) => { const m = (b[0] * b[0] + b[1] * b[1]) >> P; if (!m) return null; const t = mul(a, [b[0], -b[1]]); return [(t[0] << P) / m, (t[1] << P) / m]; };
const lg = a => { const m = a[0] * a[0] + a[1] * a[1]; if (!m) return -1e4; const l = m.toString(2).length; return (l - 2 * Number(P)) / 2; };
function orb(c, k, p) { let z = [0n, 0n], d = [0n, 0n], s; for (let i = 0; i < k + p; i++) { if (i === k) s = [z, d]; d = mul(d, z); d = [2n * d[0] + one, 2n * d[1]]; z = mul(z, z); z = [z[0] + c[0], z[1] + c[1]]; if (lg(z) > 6) return null; } return [z, d, s]; }
function newton(c, k, p, it) { for (let i = 0; i < it; i++) { const o = orb(c, k, p); if (!o) return null; const [z, d, s] = o; const st = k < 0 ? div(z, d) : div(sub(z, s[0]), sub(d, s[1])); if (!st || lg(st) > 0) return null; c = sub(c, st); if (lg(st) < -1150) return c; } return null; }
const dec = b => { const s = b < 0n; if (s) b = -b; const f = (b & (one - 1n)) * 10n ** 335n >> P; return (s ? '-' : '') + (b >> P) + '.' + f.toString().padStart(335, '0'); };
// quick double search
function find(sx, sy, r) { let best = null; for (let p = 1; p <= 4; p++) for (let k = 2; k < 40; k++) { let x = sx, y = sy, ok = 0; for (let it = 0; it < 40; it++) { let zx = 0, zy = 0, dx = 0, dy = 0, ax, ay, bx, by; for (let i = 0; i < k + p; i++) { if (i === k) [ax, ay, bx, by] = [zx, zy, dx, dy];[dx, dy] = [2 * (dx * zx - dy * zy) + 1, 2 * (dx * zy + dy * zx)];[zx, zy] = [zx * zx - zy * zy + x, 2 * zx * zy + y]; } const fxx = zx - ax, fy = zy - ay, gx = dx - bx, gy = dy - by, m = gx * gx + gy * gy; if (!(m > 0) || !isFinite(m)) break; const ux = (fxx * gx + fy * gy) / m, uy = (fy * gx - fxx * gy) / m; x -= ux; y -= uy; if (Math.hypot(ux, uy) < 1e-14) { ok = 1; break; } } const dist = Math.hypot(x - sx, y - sy); if (!ok || dist > r) continue; let zx = 0, zy = 0, a; const zs = [[0, 0]]; for (let i = 0; i < k + p; i++) { [zx, zy] = [zx * zx - zy * zy + x, 2 * zx * zy + y]; zs.push([zx, zy]); } if (Math.hypot(zs[k - 1][0] - zs[k - 1 + p][0], zs[k - 1][1] - zs[k - 1 + p][1]) < 1e-5) continue; if (!best || dist < best.dist) best = { x, y, k, p, dist }; } return best; }
const out = {};
for (const [name, x, y, r] of [['seahorse', -0.77568377, 0.13646737, .01], ['star', -0.10109636, 0.95628651, .001], ['elephant', 0.2925755, -0.0149977, .02], ['triple', -0.0884, 0.6547, .02], ['whirl', -0.7436439, 0.1318259, .003]]) {
  const b = find(x, y, r); if (!b) { console.log(name, 'none'); continue; }
  const c = newton([fx(b.x), fx(b.y)], b.k, b.p, 14); console.log(name, b, !!c); if (!c) continue; out[name] = [dec(c[0]), dec(c[1])];
  // A tiny copy near the spiral: the first n whose critical orbit can reach 0 inside a small disc.
  for (const bits of [40, 90]) for (let a = 0, got = 0; a < 6 && !got; a++) {
    const o = [fx(Math.cos(a)) >> BigInt(bits), fx(Math.sin(a)) >> BigInt(bits)], r = -bits - 1.5; let q = [c[0] + o[0], c[1] + o[1]];
    let z = [0n, 0n], d = [0n, 0n], n = 0; for (let i = 1; i < 4000; i++) { d = mul(d, z); d = [2n * d[0] + one, 2n * d[1]]; z = mul(z, z); z = [z[0] + q[0], z[1] + q[1]]; if (lg(z) > 6) break; if (lg(z) < lg(d) + r) { n = i; break; } }
    const m = n && newton(q, -1, n + 1, 40); if (!m) continue;
    z = [0n, 0n]; let l = [one, 0n], s = [one, 0n];
    for (let i = 1; i < n; i++) { z = mul(z, z); z = [z[0] + m[0], z[1] + m[1]]; l = mul(l, z); l = [2n * l[0], 2n * l[1]]; const w = div([one, 0n], l); if (w) s = [s[0] + w[0], s[1] + w[1]]; }
    const size = -(lg(s) + 2 * lg(l)); console.log('  mini', name, 'period', n, 'size 2^', size.toFixed(1), 'offset 2^', lg(sub(m, c)).toFixed(1)); out[name + '-mini' + bits] = [dec(m[0]), dec(m[1]), size]; got = 1;
  }
}
(await import('node:fs')).writeFileSync(process.argv[2], JSON.stringify(out));
