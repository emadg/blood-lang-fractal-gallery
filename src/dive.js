/* ---------- Finding tiny copies of the set ----------
   1. scan: follow many points of the view at once, as small offsets from one exact orbit, and note the step at
      which each comes close enough to 0 that a centre of that period must be near.
   2. centre: Newton's method, in exact arithmetic, gives the centre. Low periods are tried first: they are cheap.
   3. sizeOf: the orbit's derivatives give the size and tilt, and tell a snowman (heart shape) from a round bulb.
   Everything slow is a generator that pauses often, so a search can take seconds without freezing the page. */
const settle = (it, ms = Infinity) => { const end = performance.now() + ms; let r; do r = it.next(); while (!r.done && performance.now() < end); return r.done ? r.value : null; };

const field = P => {                        // complex arithmetic with P fraction bits
  const B = BigInt(P), one = 1n << B, mul = (a, b) => [(a[0] * b[0] - a[1] * b[1]) >> B, (a[0] * b[1] + a[1] * b[0]) >> B];
  const lg = a => { const t = a[0] * a[0] + a[1] * a[1]; return t ? (t.toString(2).length - 2 * P) / 2 : -1e5; };
  const div = (a, b) => { const t = b[0] * b[0] + b[1] * b[1]; if (!t) return null; const u = [a[0] * b[0] + a[1] * b[1], a[1] * b[0] - a[0] * b[1]]; return [(u[0] << B) / t, (u[1] << B) / t]; };
  const next = (z, c) => [(z[0] * z[0] - z[1] * z[1] >> B) + c[0], (z[0] * z[1] >> (B - 1n)) + c[1]];
  const step = (z, d, c) => { d = mul(d, z); return [next(z, c), [2n * d[0] + one, 2n * d[1]]]; };
  // Must be asked at every step: once a point escapes, its digits double each time, which would freeze the page.
  const far = one << 6n, gone = z => z[0] > far || z[0] < -far || z[1] > far || z[1] < -far;
  const cut = BigInt(Math.max(0, P - 900)), unit = 2 ** -(P - Number(cut)), real = v => Number(v >> cut) * unit;
  return { P, one, mul, lg, div, next, step, gone, real };
};

// Numbers too large or small for a double: [re, im, power of two].
const fit2 = (x, y, e) => { const m = Math.max(Math.abs(x), Math.abs(y)); if (!m) return [0, 0, 0]; if (m < 1e50 && m > 1e-50) return [x, y, e]; const k = Math.floor(Math.log2(m)); return [x / 2 ** k, y / 2 ** k, e + k]; };
const times2 = (a, b) => fit2(a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0], a[2] + b[2]);
const plus2 = (a, b) => { if (!a[0] && !a[1]) return b; if (!b[0] && !b[1]) return a; if (a[2] < b[2]) [a, b] = [b, a]; const k = 2 ** (b[2] - a[2]); return fit2(a[0] + b[0] * k, a[1] + b[1] * k, a[2]); };
const over2 = (a, b) => { const t = b[0] * b[0] + b[1] * b[1]; return fit2((a[0] * b[0] + a[1] * b[1]) / t, (a[1] * b[0] - a[0] * b[1]) / t, a[2] - b[2]); };

function* scan(v, spots, near, steps) {      // spots are plane offsets in units of 2^v.r; near is log2 of the reach
  const P = Math.min(F, Math.ceil(Math.max(0, -v.r) * 1.15 + 100)), { next, gone, real } = field(P), sh = BigInt(F - P), c = [v.x >> sh, v.y >> sh];
  const X = new Float64Array(steps + 1), Y = new Float64Array(steps + 1); let z = [0n, 0n], len = 0, ready = 0;
  const found = [], scale = 2 ** v.r;
  const grow = function* (to) { while (ready < to && !len) { z = next(z, c); ready++; X[ready] = real(z[0]); Y[ready] = real(z[1]); if (gone(z)) len = ready; if (!(ready & 63)) yield; } };
  for (const q of spots) {
    const cx = q[0] * scale, cy = q[1] * scale; let a = 0, b = 0, j = 0, dx = 0, dy = 0, one = 1, reach = 2 ** near;
    for (let i = 1; i <= steps; i++) {
      const wx = X[j] + a, wy = Y[j] + b, ex = 2 * (wx * dx - wy * dy) + one; dy = 2 * (wx * dy + wy * dx); dx = ex;
      const tx = 2 * X[j] + a, ty = 2 * Y[j] + b, na = tx * a - ty * b + cx; b = tx * b + ty * a + cy; a = na; j++;
      if (j > ready && !len) yield* grow(Math.min(steps, j + 2000));
      const x = X[j] + a, y = Y[j] + b, m = Math.max(Math.abs(x), Math.abs(y)), g = Math.max(Math.abs(dx), Math.abs(dy));
      if (m > 4) break;
      if (m < reach * g) { found.push([i, q]); break; }
      if (g > 1e90) { dx *= 2 ** -200; dy *= 2 ** -200; one *= 2 ** -200; reach *= 2 ** 200; }
      if (m < Math.max(Math.abs(a), Math.abs(b)) || (len && j >= len)) { a = x; b = y; j = 0; }
      if (!(i & 4095)) yield;
    }
    yield;
  }
  return found;
}

function* centre(f, c, n, done, tries = 40) {     // Newton's method; done is log2 of the last step's allowed size
  for (let t = 0; t < tries; t++) {
    let z = [0n, 0n], d = [0n, 0n]; for (let i = 0; i < n; i++) { [z, d] = f.step(z, d, c); if (f.gone(z)) return null; if (!(i & 31)) yield; }
    const s = f.div(z, d); if (!s) return null; c = [c[0] - s[0], c[1] - s[1]]; if (f.lg(s) < done) return c;
  }
  return null;
}

// s is log2 of the copy's size and a its tilt: its head's centre is at c minus that. Null unless it is a
// true copy of the whole set, with a heart-shaped body, a head and two hands, and at least 2^least in size.
function* sizeOf(c, n, P, least = -1e4) {
  const f = field(P), two = [2, 0, 0], one = [1, 0, 0]; let z = c, dc = one, dz = one, cc = [0, 0, 0], cz = [0, 0, 0];
  for (let i = 1; i < n; i++) {
    const w = fit2(2 * f.real(z[0]), 2 * f.real(z[1]), 0);
    cc = plus2(times2(w, cc), times2(two, times2(dc, dc))); cz = plus2(times2(w, cz), times2(two, times2(dc, dz))); dc = plus2(times2(w, dc), one); dz = times2(w, dz);
    z = f.next(z, c); if (f.gone(z)) return null; if (!(i & 31)) yield;
  }
  const est = over2(one, times2(dc, dz)), e = times2(plus2(over2(cc, times2(two, dc)), over2(cz, dz)), est), er = -e[0] * 2 ** e[2], ei = -e[1] * 2 ** e[2];
  if (!(Math.hypot(er, ei) < Math.hypot(er - 1, ei))) return null;
  const s = Math.log2(Math.hypot(est[0], est[1])) + est[2], tilt = Math.atan2(est[1], est[0]); if (s < least) return null;
  // A snowman needs a head: a centre of period 2n, 1 body-length away. Where it really is gives the exact size.
  const e0 = Math.floor(s), k = 2 ** (s - e0), big_ = v => shl(BigInt(Math.round(v * k * 2 ** 50)), P + e0 - 50);
  const head = yield* centre(f, [c[0] - big_(Math.cos(tilt)), c[1] - big_(Math.sin(tilt))], 2 * n, s - 30, 12); if (!head) return null;
  const arm = [c[0] - head[0], c[1] - head[1]], up = BigInt(Math.max(0, Math.round(-s))), x = f.real(arm[0] << up), y = f.real(arm[1] << up), size = Math.log2(Math.hypot(x, y)) - Number(up);
  if (!(Math.abs(size - s) < .5)) return null;
  if (size < -60 && n > 500) return { s: size, a: Math.atan2(y, x) };    // copies this small are not bent
  const fit = yield* fitOf(f, c, arm, n, size); return fit && { s: size, a: Math.atan2(y, x), fit };
}
// How the copy is bent: find the true centres of its two hands (period 3n) and return the p and q for which
// u + u(u+1)(p + qu) moves them to where the whole set has them. Body and head stay put.
function* fitOf(f, c, arm, n, size) {
  const fix = v => BigInt(Math.round(v * 2 ** 50)) * f.one >> 50n, cx = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]], over = (a, b) => { const t = b[0] ** 2 + b[1] ** 2; return [(a[0] * b[0] + a[1] * b[1]) / t, (a[1] * b[0] - a[0] * b[1]) / t]; };
  const found = [];
  for (const y of [.7448617666, -.7448617666]) {
    const want = [-.1225611669, y], by = f.mul(arm, want.map(fix)), h = yield* centre(f, [c[0] + by[0], c[1] + by[1]], 3 * n, size - 24, 14);
    const u = h && f.div([h[0] - c[0], h[1] - c[1]], arm); if (!u) return null;
    const at = u.map(f.real); if (Math.hypot(at[0] - want[0], at[1] - want[1]) > .3) return null;
    found.push([at, over([want[0] - at[0], want[1] - at[1]], cx(at, [at[0] + 1, at[1]]))]);
  }
  const [[u, g], [v, k]] = found, q = over([g[0] - k[0], g[1] - k[1]], [u[0] - v[0], u[1] - v[1]]), qu = cx(q, u);
  return [g[0] - qu[0], g[1] - qu[1], ...q];
}

// The copy of period n near the plane offset q of the view v, or null.
function* copyAt(v, q, n, P, least) {
  const f = field(P), sh = BigInt(F - P), e = Math.floor(v.r), k = 2 ** (v.r - e);
  const c = yield* centre(f, [v.x + big(q[0] * k, e) >> sh, v.y + big(q[1] * k, e) >> sh], n, 12 - P); if (!c) return null;
  const x = c[0] << sh, y = c[1] << sh; if (Math.hypot(num(x - v.x, e), num(y - v.y, e)) > 1.5 * k) return null;
  const got = yield* sizeOf(c, n, P, least); return got && got.s > 40 - P ? { x, y, n, ...got } : null;
}
// Copies are looked for in proportion to the view: from 2^4 to 2^24 (17 million) times smaller than it. Deep
// places often have none that big, so there the smallest allowed goes down with the depth.
// Almost all of a snowman's outline escapes within 12 to 14 times its period, at any depth. The page draws at most
// 250,000 steps, so one with a longer period than this would only show as clothes on a white field.
const DRAWABLE = 20000;
function* findCopy(v, spots) {
  const born = performance.now(), least = Math.max(DEEPEST + 4, v.r - Math.max(24, -1.2 * v.r)), P = Math.min(F, Math.ceil(Math.max(0, -v.r) * 2.4 + 120)), seen = {}; let best = null;
  for (const reach of [3.5, 6, 9, 12]) {     // look around each point, then closer and closer to it
    const order = (yield* scan(v, spots, v.r - reach, DRAWABLE)).map(([n, q]) => [n * (1 + Math.random()), n, q]).sort((a, b) => a[0] - b[0]);
    for (const [, n, q] of order) {
      if ((seen[n] = (seen[n] || 0) + 1) > 3) continue;
      const time = performance.now() - born; if (time > 4000 || (best && time > 1500)) return best;
      const got = yield* copyAt(v, q, n, P, least); if (!got || got.s > v.r - 4) continue;
      if (got.s < v.r - 9) return got; best = best || got;
    }
    if (best) return best;
  }
  return best;
}
// The snowman somebody clicked at offset q, or null. Following one point is cheap, so this works far deeper than
// a search does. The click has to land on the snowman, or miss it by no more than slack, and it
// has to be at least 2^least of the view in size. One a little smaller comes back as { small: true }.
function* copyClicked(v, q, slack = 0, least = -5) {
  const tried = new Set(), P = Math.min(F, Math.ceil(Math.max(0, -v.r) * 2.4 + 140)), e = Math.floor(v.r), k = 2 ** (v.r - e);
  for (const reach of [6, 4.5, 3, 1.5, .3]) for (const [n] of yield* scan(v, [q], v.r - reach, DRAWABLE)) {
    if (n === 1 || tried.has(n)) continue; tried.add(n);
    const got = yield* copyAt(v, q, n, P, v.r + least - 3); if (!got) continue;
    if (Math.hypot(num(got.x - v.x, e) - q[0] * k, num(got.y - v.y, e) - q[1] * k) < 1.4 * 2 ** (got.s - e) + slack * k) return got.s < v.r + least ? { small: true } : got;
  }
  return null;
}
// Whether a point is on the body or head of the whole set; a copy's points are first turned and scaled to match.
const onSnowman = (x, y) => { const p = (x - .25) ** 2 + y * y; return p * (p + x - .25) < y * y / 4 || (x + 1) ** 2 + y * y < 1 / 16; };
// Whether the view has zoomed so far past a dressed snowman that any shape on screen is another, smaller one beside it.
const farInside = (copy, r) => r < copy.s - 3;
// The snowman the view has stopped at, judged by the period most of the inside points share.
function* copyHere(v, spots) {
  const count = {}, at = {}; for (const [n, q] of yield* scan(v, spots, v.r - 1.2, 20000)) { count[n] = (count[n] || 0) + 1; at[n] = at[n] || q; }
  for (const n of Object.keys(count).map(Number).sort((a, b) => count[b] - count[a]).slice(0, 6)) {
    const got = yield* copyAt(v, at[n], n, Math.min(F, Math.ceil(-v.r * 2.2 + 140)), v.r - 6); if (got && got.s < v.r + 3) return got;
  }
  return null;
}
