const $ = id => document.getElementById(id);
const fail = t => { $('fail').textContent = t; $('fail').hidden = false; throw new Error(t); };

/* ---------- Numbers: positions are BigInts with 1056 fraction bits ---------- */
const F = 1056, ONE = 1n << 1056n, DEEPEST = -1000;
const shl = (b, n) => n >= 0 ? b << BigInt(n) : b >> BigInt(-n);
const big = (m, e) => shl(BigInt(Math.round(m * 2 ** 50)), F + e - 50);          // m * 2^e
const num = (b, e) => Number(shl(b, 60 - F - e)) / 2 ** 60;                      // b / 2^e
const bits = b => (b < 0n ? -b : b).toString(2).length - F;
const parse = s => { const m = /^(-?)(\d)(?:\.(\d+))?$/.exec(s); if (!m) return null; const f = m[3] || '0'; const v = (BigInt(m[2] + f) << BigInt(F)) / 10n ** BigInt(f.length); return m[1] ? -v : v; };
const text = (b, digits) => { const n = b < 0n; if (n) b = -b; const s = ((b * 10n ** BigInt(digits) + ONE / 2n) >> BigInt(F)).toString().padStart(digits + 1, '0'); return (n ? '-' : '') + s.slice(0, -digits) + '.' + s.slice(-digits); };

/* ---------- Blood engine: reference orbits ---------- */
let blood;
const orbit = (x, y, n, max) => {
  const inp = blood.blood_alloc(n * 16, 16) >>> 0, out = blood.blood_alloc(max * 16, 16) >>> 0;
  if (!inp || !out) fail('The page ran out of memory. Reload to start again.');
  const u = new Uint32Array(blood.memory.buffer, inp, n * 4).fill(0);
  [x, y].forEach((v, k) => { let b = BigInt.asUintN(32 * n, v >> BigInt(F - 32 * (n - 1))); for (let i = 0; i < n; i++) { u[(2 + k) * n + i] = Number(b & 0xffffffffn); b >>= 32n; } });
  const c = blood.orbit(0, inp, n, inp + 4 * n, n, inp + 8 * n, n, inp + 12 * n, n, out, max * 4) >>> 0;
  const r = new Float32Array(blood.memory.buffer, out, c * 4).slice();
  blood.blood_free(out, max * 16); blood.blood_free(inp, n * 16);
  return r;
};

/* ---------- State ---------- */
const PERF = /[?&]perf/.test(location.search), log = (what, ms, more) => { if (PERF) (window.perf = window.perf || []).push([what, Math.round(ms), more]); };
const PALETTES = [
  ['Classic', '#071033', '#000764 #206bcb #edffff #ffaa00 #3a0f05'],
  ['Reef', '#03181d', '#00313b #00a6a6 #f3ffd9 #ff7a59 #7b1e4b'],
  ['Peacock', '#0b1020', '#10254f #0077a8 #1fd3a2 #e9f56b #1b6b4a'],
  ['Ember', '#160505', '#240808 #a31515 #ff6b1a #ffe58a #5a1836'],
  ['Orchard', '#101a08', '#1d3b12 #86b817 #fff3b0 #e8432e #5c1230'],
  ['Candy', '#1c0a24', '#38125e #e0338b #ffd3e8 #37c8e8 #1b3f9c'],
  ['Glacier', '#050d18', '#0b2545 #3f8fc4 #ffffff #8fb8d6 #1c3d63'],
  ['Festival', '#120a14', '#e63946 #ffb703 #f1faee #2a9d8f #3a2b7d'],
  ['Snowman', '#0b1d38', '#0a1a33 #16456f #3f8dbb #b4e2f2 #1c4d7b'],
];
const SNOW = PALETTES.length - 1;
const HOME = { x: big(-.65, 0), y: 0n, r: Math.log2(1.3) };
const view = { ...HOME };
const look = { pal: 0, bands: .6, shift: .08, relief: .55, detail: 0, cycle: false, a: 0 };
const smooth = !matchMedia('(prefers-reduced-motion:reduce)').matches;
const phone = matchMedia('(max-width:820px),(max-height:500px) and (orientation:landscape)').matches;
let changed = 0, version = 1, flight = null, moving = 0;
// look.a is how far the picture is turned clockwise, in degrees. Screen offsets turn into plane offsets.
const rot = a => [Math.cos(a * Math.PI / 180), Math.sin(a * Math.PI / 180)], whole = a => (a % 360 + 360) % 360;
const toPlane = ([x, y]) => { const [c, s] = rot(look.a); return [x * c - y * s, x * s + y * c]; };
const touch = () => { changed = performance.now(); version++; };
let boost = 1;                              // doubles while pixels still escape near the limit
const LIMIT = 250000, maxIter = r => Math.round(Math.min(LIMIT, (500 + 80 * Math.max(0, HOME.r - r)) * boost * 2 ** look.detail));

/* ---------- GPU ---------- */
const cv = $('gl'), gl = cv.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
if (!gl) fail('This explorer needs WebGL 2. Turn on hardware acceleration in your browser, or open it in another one.');
cv.addEventListener('webglcontextlost', e => { e.preventDefault(); $('fail').textContent = 'The graphics card stopped responding. Reload the page to carry on.'; $('fail').hidden = false; });
const program = fs => {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) fail('Shader: ' + gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
  gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) fail('Shader: ' + gl.getProgramInfoLog(p));
  const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
  return { p, u };
};
const pStep = program(STEP), pKeep = program(KEEP), pCol = program(COLOUR), pShow = program(SHOW);
const tex = (target, filter) => { const t = gl.createTexture(); gl.bindTexture(target, t); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(target, k, filter); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(target, k, gl.CLAMP_TO_EDGE); return t; };
const target2d = (fmt, w, h, filter) => { const t = tex(gl.TEXTURE_2D, filter); gl.texStorage2D(gl.TEXTURE_2D, 1, fmt, w, h); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f, w, h }; };
const bind = (unit, t, kind = gl.TEXTURE_2D) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(kind, t); };
const draw = (fb, w, h) => { gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, w, h); gl.drawArrays(gl.TRIANGLES, 0, 3); };
gl.bindVertexArray(gl.createVertexArray());

const LAYERS = 4, GRID = 48;
const grid = target2d(gl.RGBA32UI, GRID, GRID, gl.NEAREST), gridData = new Uint32Array(GRID * GRID * 4), gridF = new Float32Array(gridData.buffer);
let W = 0, H = 0, state = [], slots = [];
const resize = () => {
  const w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return;
  const s = Math.min(devicePixelRatio || 1, 2, Math.sqrt((phone ? 9e5 : 1.9e6) / (w * h)));
  const nw = Math.max(2, Math.round(w * s)), nh = Math.max(2, Math.round(h * s)); if (nw === W && nh === H) return;
  for (const a of state) { gl.deleteTexture(a.t); gl.deleteFramebuffer(a.f); }
  for (const a of slots) { gl.deleteTexture(a.res); a.fbs.forEach(f => gl.deleteFramebuffer(f)); gl.deleteTexture(a.img.t); gl.deleteFramebuffer(a.img.f); }
  W = cv.width = nw; H = cv.height = nh;
  state = [0, 1].map(() => target2d(gl.RGBA32UI, W, H, gl.NEAREST));
  slots = [0, 1].map(() => {
    const res = tex(gl.TEXTURE_2D_ARRAY, gl.NEAREST); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RG32UI, W, H, LAYERS);
    const fbs = [...Array(LAYERS)].map((_, i) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, res, 0, i); return f; });
    return { res, fbs, img: target2d(gl.RGBA8, W, H, gl.LINEAR), job: null };
  });
  job = null; shown = null; touch();
};

const palTex = tex(gl.TEXTURE_2D, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const setPalette = () => {
  const s = PALETTES[look.pal][2].split(' ').map(rgb), d = new Uint8Array(1024 * 4);
  for (let i = 0; i < 1024; i++) { const p = i / 1024 * s.length, k = Math.floor(p), f = p - k, t = f * f * (3 - 2 * f), a = s[k], b = s[(k + 1) % s.length]; for (let c = 0; c < 3; c++) d[i * 4 + c] = Math.sqrt(a[c] ** 2 * (1 - t) + b[c] ** 2 * t); d[i * 4 + 3] = 255; }
  bind(0, palTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1024, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, d);
};

/* ---------- Reference orbits, reused while the view stays near them ---------- */
let refs = [];
const offset = (v, r) => { const e = Math.floor(v.r); return [num(v.x - r.x, e), num(v.y - r.y, e)]; };
const makeRef = (x, y, r, iters) => {
  const t0 = performance.now();
  const n = Math.min(34, Math.max(4, Math.ceil((90 - r) / 32) + 1));
  const d = orbit(x, y, n, iters + 2), len = d.length / 4, h = Math.ceil(len / 2048), t = tex(gl.TEXTURE_2D, gl.NEAREST);
  const full = new Float32Array(2048 * h * 4); full.set(d);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 2048, h, 0, gl.RGBA, gl.FLOAT, full);
  const ref = { x, y, r, bits: 32 * (n - 1), end: len - 1, cap: len < iters + 2 ? Infinity : iters, t };
  log('orbit', performance.now() - t0, len + ' points'); refs.unshift(ref); for (const old of refs.splice(4)) if (!(job && job.ref === old)) gl.deleteTexture(old.t);
  return ref;
};
const refFor = (v, iters) => refs.find(r => { if (r.bits < 60 - v.r || r.cap < iters) return false; const [a, b] = offset(v, r); return Math.hypot(a, b) < 5; })
  || makeRef(v.x, v.y, v.r - 40, Math.ceil(iters * 1.4));

/* ---------- Drawing jobs: a quick coarse one while moving, then full detail ---------- */
const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2'), queries = []; let spare = [];
const BUDGET = 9;                           // milliseconds of iterating per frame
let job = null, shown = null, rate = 4e7, lo = 0, hi = 60, loT = 0, hiT = 60, first = true, dirty = true;
const JIT = [[0, 0], [.5, .25], [-.25, .5], [.25, -.5]];
const stepsFor = v => Math.max(maxIter(v.r), copy && copy.n && bodyAt(v)[4] ? Math.min(LIMIT, copy.n * 14) : 0);      // see DRAWABLE
const start = coarse => {
  const v = { ...view, a: look.a }, iters = stepsFor(v), slot = slots.find(s => !shown || s !== shown.slot), div = coarse ? (phone ? 2 : 2.5) : 1;
  job = { v, version, coarse, slot, iters, w: Math.ceil(W / div), h: Math.ceil(H / div), n: 0, layer: 0, ref: refFor(v, iters), born: performance.now(), probe: performance.now(), stop: Infinity };
};
const sample = j => {                       // read a 48 x 48 summary back from the GPU
  gl.useProgram(pKeep.p); bind(0, state[0].t); gl.uniform1i(pKeep.u.uS, 0); gl.uniform1f(pKeep.u.uOpen, -2); gl.uniform2f(pKeep.u.uGrid, j.w / GRID, j.h / GRID);
  draw(grid.f, GRID, GRID); gl.readPixels(0, 0, GRID, GRID, gl.RGBA_INTEGER, gl.UNSIGNED_INT, gridData);
  let open = 0; const mu = []; for (let i = 0; i < GRID * GRID; i++) { const v = gridF[i * 4]; if (v < 0) open++; else mu.push(v); }
  return { open, mu: mu.sort((a, b) => a - b) };
};
const sampleSlot = j => { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, j.slot.fbs[0]); const row = new Uint32Array(j.w * 4), y0 = i => Math.min(j.h - 1, Math.floor((i + .5) * j.h / GRID)); for (let y = 0; y < GRID; y++) { gl.readPixels(0, y0(y), j.w, 1, gl.RGBA_INTEGER, gl.UNSIGNED_INT, row); for (let x = 0; x < GRID; x++) gridData[(y * GRID + x) * 4] = row[Math.floor((x + .5) * j.w / GRID) * 4]; } };
const keep = (j, open) => { gl.useProgram(pKeep.p); bind(0, state[0].t); gl.uniform1i(pKeep.u.uS, 0); gl.uniform1f(pKeep.u.uOpen, open); gl.uniform2f(pKeep.u.uGrid, 0, 0); draw(j.slot.fbs[j.layer], j.w, j.h); };
const colour = (j, count) => {
  gl.useProgram(pCol.p); const u = pCol.u; bind(0, j.slot.res, gl.TEXTURE_2D_ARRAY); bind(1, palTex); gl.uniform1i(u.uR, 0); gl.uniform1i(u.uP, 1); gl.uniform1i(u.uCount, count); gl.uniform2i(u.uLim, j.w - 1, j.h - 1);
  gl.uniform1f(u.uLo, lo); gl.uniform1f(u.uHi, hi); gl.uniform1f(u.uBands, 2 ** look.bands * .5); gl.uniform1f(u.uShift, look.shift); gl.uniform1f(u.uRelief, look.relief);
  gl.uniform3f(u.uInk, ...rgb(PALETTES[look.pal][1]).map(c => c / 255)); 
  const snow = look.pal === SNOW, b = snow ? bodyAt(j.v) : [0, 0, 0, 0, 0, [0, 0, 0, 0]]; gl.uniform4f(u.uFit, ...b[5]); gl.uniform1f(u.uSlack, b[4]); gl.uniform1f(u.uSnow, snow ? 1 : 0); gl.uniform2f(u.uRot, ...rot(j.v.a)); gl.uniform2f(u.uSize, j.w, j.h); gl.uniform2f(u.uAt, b[0], b[1]); gl.uniform2f(u.uPer, b[2], b[3]);
  draw(j.slot.img.f, j.w, j.h);
};
// Which snowman to dress: the whole set, or the tiny copy we last flew to. s is log2 of its size, a its tilt.
const WHOLE = { x: 0n, y: 0n, s: 0, a: 0 }; let copy = null;
const bodyAt = v => {
  const near = c => { const e = Math.floor(v.r); return v.r < Math.min(c.s + 7, -1.5) && Math.hypot(num(v.x - c.x, e), num(v.y - c.y, e)) < 2 ** Math.max(3, c.s - v.r + 2.5); };
  const c = copy && near(copy) ? copy : WHOLE, e = Math.floor(c.s), k = 2 ** (c.s - e), dx = num(v.x - c.x, e) / k, dy = num(v.y - c.y, e) / k, co = Math.cos(-c.a), si = Math.sin(-c.a), m = 2 ** (v.r - c.s);
  return [dx * co - dy * si, dx * si + dy * co, m * co, m * si, c === WHOLE ? 0 : .06, c.fit || [0, 0, 0, 0]];
};
const work = dt => {
  const j = job, px = j.w * j.h, e = Math.floor(j.v.r), [ox, oy] = offset(j.v, j.ref), jit = JIT[j.layer];
  if (timer) {
    const off = gl.getParameter(timer.GPU_DISJOINT_EXT);
    while (queries.length && gl.getQueryParameter(queries[0].q, gl.QUERY_RESULT_AVAILABLE)) { const { q, full } = queries.shift(), ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; spare.push(q); if (!off && ms > 0 && (full || ms > BUDGET)) rate = Math.min(2e12, Math.max(2e6, rate * Math.max(.3, Math.min(1.8, BUDGET / ms)))); }
    if (queries.length > 2) return;           // the GPU is behind, so let it catch up
  } else if (dt < 200) rate = Math.min(4e10, Math.max(2e6, rate * (dt > 34 ? .7 : dt < 21 ? 1.3 : 1)));
  // Most pixels finish early, so the same time buys more steps as the job goes on.
  const steps = Math.max(8, Math.min(timer ? 30000 : 4000, Math.round(rate / px)));
  let todo = Math.min(steps, j.iters - j.n);
  gl.useProgram(pStep.p); const u = pStep.u; gl.uniform1i(u.uS, 0); gl.uniform1i(u.uO, 1); bind(1, j.ref.t);
  gl.uniform2f(u.uSize, j.w, j.h); gl.uniform2f(u.uJit, ...jit); gl.uniform2f(u.uOff, ox, oy); gl.uniform1f(u.uM, 2 ** (j.v.r - e)); gl.uniform2f(u.uRot, ...rot(j.v.a)); gl.uniform1i(u.uE, e); gl.uniform1i(u.uEnd, j.ref.end);
  let q = null; if (timer) { q = spare.pop() || gl.createQuery(); gl.beginQuery(timer.TIME_ELAPSED_EXT, q); queries.push({ q, full: todo === steps }); }
  while (todo > 0) { const s = Math.min(todo, 500); gl.uniform1i(u.uN, j.n); gl.uniform1i(u.uSteps, s); bind(0, state[0].t); draw(state[1].f, j.w, j.h); state.reverse(); j.n += s; todo -= s; }
  if (q) gl.endQuery(timer.TIME_ELAPSED_EXT);
  let end = j.n >= j.iters, now = performance.now(), s = null;
  if (!end && j.n >= j.stop) end = true;
  if (!end && j.stop === Infinity && now - j.probe > 120) { j.probe = now; s = sample(j); if (!s.open) j.stop = j.n * 1.25 + 100; }
  if (s && s.mu.length > 200 && first) levels(s, true);
  if (!end) { if (!j.layer && !j.coarse) { keep(j, -2); colour(j, 1); j.live = true; } dirty = true; return; }
  if (!j.layer) {
    s = sample(j); let late = 0; for (let i = s.mu.length - 1; i >= 0 && s.mu[i] > j.iters * .6; i--) late++;
    if (!j.coarse && (late > 11 || (s.mu.length < 30 && j.v.r < -20)) && s.open && j.iters < LIMIT) {      // the second: deep down, nothing at all has escaped yet
      boost *= 2; j.iters = Math.min(LIMIT, j.iters * 2); if (j.ref.cap < j.iters) j.ref = makeRef(j.ref.x, j.ref.y, j.ref.r, Math.ceil(j.iters * 1.4));
      dirty = true; return;
    }
    if (boost > 1 && s.mu.length && s.mu[s.mu.length - 1] < j.iters * .12) boost /= 2;
  }
  keep(j, -1);
  if (!j.layer) { levels(s, first); shown = j; j.live = false; }
  log(j.coarse ? 'coarse' : 'layer' + j.layer, performance.now() - j.born, j.iters + ' iters'); j.born = performance.now();
  j.layer++; j.n = 0; j.stop = Infinity; dirty = true; colour(j, j.layer);
  if (j.layer === 1 && !j.coarse && look.pal === SNOW && !flight && !moving) { dressNearby(); count(); }
  if (j.coarse || j.layer === LAYERS) job = null;
};
const levels = (s, snap) => {
  if (s.mu.length < 30) return;
  loT = s.mu[Math.floor(s.mu.length * .01)]; hiT = Math.max(loT + 4, s.mu[Math.floor(s.mu.length * .93)]);
  if (snap) { lo = loT; hi = hiT; first = false; }
};

// Points of the picture on screen, as plane offsets in units of the view: [iterations, offset, distance].
const cells = () => { const j = shown, m = Math.min(j.w, j.h), out = []; for (let i = 0; i < GRID * GRID; i++) { const q = [((i % GRID + .5) / GRID - .5) * 2 * j.w / m, ((Math.floor(i / GRID) + .5) / GRID - .5) * 2 * j.h / m]; out.push([gridF[i * 4], toPlane(q), Math.hypot(...q)]); } return out; };
const dressNearby = () => {                 // uses the sample just read back
  if (view.r > -1.5 || (copy && bodyAt(view)[4] && !farInside(copy, view.r))) return;
  const inside = cells().filter(c => c[0] < 0 && c[2] < 1.2).sort((a, b) => a[2] - b[2]), every = Math.ceil(inside.length / 40);
  const got = inside.length && settle(copyHere({ ...view }, inside.filter((c, i) => !(i % every)).map(c => c[1])), 90); if (got) { copy = got; recolour = true; }
};
// Snowmen found: each tiny one counts once, on this device. A snowman is known by its place, to a quarter of its size.
let met = new Set(); try { met = new Set(JSON.parse(localStorage.getItem('snowmen')) || []); } catch { }
const SITE = 'https://snowman.emadgohari.com/';
const tally = () => {                       // the count, and links that post it; other colours have no count, so they share the page
  const n = met.size, many = n.toLocaleString('en'), snowy = look.pal === SNOW; $('music').hidden = !snowy; music.show(snowy); $('found').hidden = !snowy; $('brag').hidden = snowy && !n;
  $('found').textContent = n ? `⛄ Snowmen found: ${many}` : '⛄ How many snowmen can you find? Press Dive.';
  const say = snowy ? `I found ${n === 1 ? 'a snowman' : many + ' snowmen'} hiding in the Mandelbrot set ⛄ How many can you find?` : 'I’m exploring the Mandelbrot set, a shape you can zoom into almost forever ✨ How deep can you go?', both = encodeURIComponent(say + ' ' + SITE), site = encodeURIComponent(SITE);
  $('to-x').href = `https://x.com/intent/post?text=${encodeURIComponent(say)}&url=${site}`; $('to-bluesky').href = 'https://bsky.app/intent/compose?text=' + both;
  $('to-whatsapp').href = 'https://wa.me/?text=' + both; $('to-facebook').href = 'https://www.facebook.com/sharer/sharer.php?u=' + site;
};
const count = clicked => {                  // true if it is a new one
  const c = dressed(); if (c === WHOLE || (!clicked && view.r > c.s + 4)) return false;
  const cut = BigInt(F + Math.round(c.s) - 2), at = [c.x, c.y].map(v => (v + (1n << cut - 1n) >> cut).toString(36)).join(), had = met.size;
  let h = 7, k = 11; for (const ch of at) { h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193); k = Math.imul(k ^ ch.charCodeAt(0), 0x5bd1e995) ^ k >>> 15; }
  met.add((h >>> 0).toString(36) + (k >>> 0).toString(36)); if (met.size === had) return false;
  tally(); music.chime(); try { localStorage.setItem('snowmen', JSON.stringify([...met])); } catch { }
  return true;
};
const measure = (c, n) => settle(sizeOf(c, n, F));

const present = () => {
  gl.useProgram(pShow.p); const u = pShow.u, live = job && job.live ? job : null;
  [[shown, 'A', 0], [live, 'B', 1]].forEach(([j, k, n]) => {
    gl.uniform1i(u['u' + k], n); bind(n, (j ? j.slot : slots[n]).img.t);
    if (!j) { gl.uniform4f(u['uD' + k], 0, 0, W, H); gl.uniform3f(u['uT' + k], 0, 0, 1); gl.uniform2f(u['uR' + k], 1, 0); return; }
    const gap = view.r - j.v.r, cap = gap < 40, e = Math.floor(j.v.r), m = 2 ** (j.v.r - e);
    gl.uniform4f(u['uD' + k], cap ? j.w : 0, j.h, W, H);
    const [jc, js] = rot(j.v.a); gl.uniform2f(u['uR' + k], ...rot(look.a - j.v.a));
    const dx = num(view.x - j.v.x, e) / m, dy = num(view.y - j.v.y, e) / m;
    gl.uniform3f(u['uT' + k], dx * jc + dy * js, dy * jc - dx * js, 2 ** Math.min(gap, 40));
  });
  gl.uniform1f(u.uTime, look.pal === SNOW ? (smooth ? performance.now() / 1000 % 3600 : 5) : -1);
  gl.uniform2f(u.uSize, W, H); gl.uniform3f(u.uBack, ...rgb(PALETTES[look.pal][1]).map(c => c / 255)); draw(null, W, H);
};

/* ---------- Moving about ---------- */
const clampR = r => Math.max(DEEPEST, Math.min(HOME.r + 1.2, r));
const unit = e => { const b = cv.getBoundingClientRect(), m = Math.min(b.width, b.height) / 2; return toPlane([(e.clientX - b.left - b.width / 2) / m, -(e.clientY - b.top - b.height / 2) / m]); };
const move = (dx, dy) => { const e = Math.floor(view.r), m = 2 ** (view.r - e); view.x += big(dx * m, e); view.y += big(dy * m, e); const lim = 3n * ONE; for (const k of ['x', 'y']) view[k] = view[k] > lim ? lim : view[k] < -lim ? -lim : view[k]; touch(); };
const zoomAt = (q, step) => { const r = clampR(view.r + step), k = 1 - 2 ** (r - view.r); move(q[0] * k, q[1] * k); view.r = r; touch(); };
let hunt = null;                            // a search for a copy, run a little in every frame
const halt = () => { flight = null; hunt = null; if (/…$/.test($('note').textContent)) $('note').hidden = true; moving = 0; sync(); };
const flyTo = (to, pace) => {
  halt(); to = { x: to.x, y: to.y, r: clampR(to.r) };
  const dx = to.x - view.x, dy = to.y - view.y, gap = Math.max(dx ? bits(dx) : -2000, dy ? bits(dy) : -2000);
  if (!smooth) { Object.assign(view, to); first = true; touch(); return; }
  const top = Math.max(view.r, to.r, Math.min(HOME.r + .4, gap + .5)), up = top - view.r, down = top - to.r, speed = pace ? Math.max(pace, (up + down) / 40) : Math.max(7, (up + down) / 13);
  flight = { from: { ...view }, to, top, t: 0, dive: !!pace, a: up / speed, b: gap < to.r - 8 ? 0 : .9, c: down / speed };
};
const fly = dt => {
  const f = flight; f.t += dt; const ease = x => x * x * (3 - 2 * x);
  if (f.t < f.a) view.r = f.from.r + (f.top - f.from.r) * ease(f.t / f.a);
  else if (f.t < f.a + f.b) { const k = BigInt(Math.round(ease((f.t - f.a) / f.b) * 2 ** 40)); view.r = f.top; view.x = f.from.x + ((f.to.x - f.from.x) * k >> 40n); view.y = f.from.y + ((f.to.y - f.from.y) * k >> 40n); }
  else { if (!f.ref) { f.ref = true; makeRef(f.to.x, f.to.y, f.to.r - 4, Math.ceil(stepsFor(f.to) * 1.05)); } const k = f.c ? Math.min(1, (f.t - f.a - f.b) / f.c) : 1; view.x = f.to.x; view.y = f.to.y; view.r = f.top + (f.to.r - f.top) * ease(k); if (k >= 1) { flight = null; sync(); } }
  touch();
};

// The head of a copy points along its tilt plus 180 degrees; this turns it to the top of the screen.
let spin = null;
const uprightOf = c => whole(c.a * 180 / Math.PI + 90);
const dressed = () => copy && bodyAt(view)[4] ? copy : WHOLE;
const turnTo = (a, wait = 0) => { const by = (whole(a - look.a) + 180) % 360 - 180; if (!smooth) { look.a = whole(a); touch(); } else spin = Math.abs(by) < .01 ? null : { from: look.a, by, t: -wait, d: .5 + Math.abs(by) / 180 }; };

/* ---------- Main loop ---------- */
let last = 0, lastMag = '';
const frame = now => {
  requestAnimationFrame(frame); const dt = now - last; last = now; const sec = Math.min(.25, dt / 1000);
  if (!W || document.hidden) return;
  if (flight) fly(sec);
  if (hunt) seek(now);
  if (spin) { spin.t += sec; const k = Math.max(0, Math.min(1, spin.t / spin.d)); if (k) { look.a = whole(spin.from + spin.by * k * k * (3 - 2 * k)); touch(); } if (k === 1) spin = null; }
  if (document.activeElement !== $('angle')) $('angle').value = look.a;
  if (moving) {
    // Slow down rather than outrun the picture.
    const lag = shown ? Math.abs(shown.v.r - view.r) : 0, r = clampR(view.r - moving * 1.5 * Math.max(.15, Math.min(1, 1.9 - lag)) * sec);
    if (r === view.r) { moving = 0; sync(); } else { view.r = r; touch(); }
  }
  if (Math.abs(lo - loT) + Math.abs(hi - hiT) > .01 * (hiT - loT)) { const k = 1 - Math.exp(-sec * 7); lo += (loT - lo) * k; hi += (hiT - hi) * k; recolour = true; }
  if (look.cycle) { look.shift = (look.shift + sec * .04) % 1; $('shift').value = look.shift; recolour = true; }
  const busy = now - changed < 100;
  if (job && job.version !== version && (!job.coarse || now - job.born > 900 || Math.abs(job.v.r - view.r) > 3)) job = null;
  if (!job && !(shown && shown.version === version && (!shown.coarse || busy))) start(busy || (!shown));
  if (job) work(dt);
  if (recolour) { if (shown) colour(shown, Math.max(1, shown.layer)); recolour = false; dirty = true; }
  if (dirty || busy || (look.pal === SNOW && smooth)) { present(); dirty = false; }
  readout();
};
let recolour = false;

const UP = n => n.toString().replace(/\d/g, d => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]);
const SIZES = [[1e3, 'a small hill'], [4e5, 'Great Britain'], [1.2e7, 'the Earth'], [1.4e8, 'Jupiter'], [1.39e9, 'the Sun'], [3e11, 'Earth’s orbit'], [9e12, 'Neptune’s orbit'], [9.5e15, 'a light-year'], [9.5e20, 'the Milky Way'], [8.8e26, 'the observable universe']];
const readout = () => {
  const l10 = (HOME.r - view.r) * Math.LOG10E * Math.LN2, key = l10.toFixed(2); if (key === lastMag) return; lastMag = key;
  const m = $('mag'); m.textContent = '';
  if (l10 < 6) { const v = 10 ** l10; m.textContent = (v < 10 ? v.toFixed(1) : Math.round(v).toLocaleString('en')) + '×'; }
  else { let e = Math.floor(l10), v = 10 ** (l10 - e); if (v >= 9.95) { v = 1; e++; } const s = document.createElement('sup'); s.textContent = e; m.append(v.toFixed(1) + ' × 10', s); }
  const width = 10 ** Math.min(300, l10) * .5, past = SIZES.filter(s => s[0] <= width).pop(), un = l10 - Math.log10(8.8e26 / .5);
  $('like').textContent = un > 1 ? `At this scale the whole set would be 10${UP(Math.floor(un))} times wider than the observable universe.` : past ? `At this scale the whole set would be wider than ${past[1]}.` : 'Scroll or pinch to go in. Drag to look around.';
  if (document.activeElement !== $('depthr') || !held) $('depthr').value = Math.sqrt(Math.max(0, HOME.r - view.r) / (HOME.r - DEEPEST));
};

/* ---------- Controls ---------- */
let noteTimer; const note = (t, ms = 4200) => { $('note').textContent = t; $('note').hidden = false; clearTimeout(noteTimer); noteTimer = setTimeout(() => $('note').hidden = true, ms); };
const sync = () => { $('dive').setAttribute('aria-pressed', !!(hunt && hunt.dive || flight && flight.dive)); $('rise').setAttribute('aria-pressed', moving < 0); };
let helping = null;                         // the depth at which Dive last gave up and asked for help
const dive = () => {
  if (hunt && hunt.dive || flight && flight.dive) { halt(); return; } halt(); if (!shown) return;
  sampleSlot(shown); const all = cells().filter(c => c[0] >= 0 && c[2] < .85), spots = all.sort(() => Math.random() - .5).slice(0, 300).map(c => c[1]);
  hunt = { it: findCopy({ ...view }, spots), born: performance.now(), dive: true, late: 5000, say: 'Looking for a hidden copy…', then: dived }; sync();
};
const seek = () => {                        // carry on with the search for part of a frame
  const h = hunt, end = performance.now() + 9, time = performance.now() - h.born; let r; do r = h.it.next(); while (!r.done && performance.now() < end);
  if (!r.done && time < h.late) { if (time > 600) note(h.say); return; }
  const to = r.done && r.value; log(h.dive ? 'dive' : 'click', time, to && to.s); halt(); h.then(to, !r.done);
};
const dived = to => {
  if (to) { copy = to; flyTo({ x: to.x, y: to.y, r: to.s + 1.4 }, 2.6); if (look.pal === SNOW) turnTo(uprightOf(copy), .8); sync(); return; }
  if (look.pal === SNOW) { helping = view.r; note('I can’t find any more down here. Can you help? Click anything that looks like a snowman.', 10000); }
  else note('No hidden copy found here. Move so the colourful edge of the set is near the middle, then dive again.');
};
// A click on an undressed shape: check whether it is a snowman, and dress it if so. Clicks on the background only
// get an answer after Dive has asked for help, and shapes too small to recognise are never matched.
const REACH = 24, SMALLEST = 10;            // in pixels of the page: how far off a click may be, and the least body-to-head distance
const insideNear = ev => {                  // nearest inside pixel to a click, and how much inside there is around it
  const j = shown, b = cv.getBoundingClientRect(), s = j.w / b.width, cx = (ev.clientX - b.left) * s, cy = (b.bottom - ev.clientY) * s, n = Math.ceil(REACH * s), x0 = Math.max(0, Math.floor(cx) - n), y0 = Math.max(0, Math.floor(cy) - n), w = Math.min(j.w, x0 + 2 * n + 1) - x0, h = Math.min(j.h, y0 + 2 * n + 1) - y0; if (w < 1 || h < 1) return null;
  const data = new Uint32Array(w * h * 4), mu = new Float32Array(data.buffer); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, j.slot.fbs[0]); gl.readPixels(x0, y0, w, h, gl.RGBA_INTEGER, gl.UNSIGNED_INT, data);
  let best = null, near = n, area = 0; for (let i = 0; i < w * h; i++) { if (!(mu[i * 4] < 0 && mu[i * 4] > -1.5)) continue; area++; const x = x0 + i % w + .5, y = y0 + Math.floor(i / w) + .5, d = Math.hypot(x - cx, y - cy); if (d < near) { near = d; best = [x, y]; } }
  const m = Math.min(j.w, j.h) / 2; return best && { q: toPlane([(best[0] - j.w / 2) / m, (best[1] - j.h / 2) / m]), area: area / s / s };
};
const TINY = 'That’s too small to tell. Zoom in closer first.';
const clicked = ev => {
  if (look.pal !== SNOW || !shown || shown.coarse || shown.version !== version) return;
  const inside = insideNear(ev), q = inside ? inside.q : unit(ev), half = Math.min(cv.clientWidth, cv.clientHeight) / 2;
  const asked = helping !== null && Math.abs(view.r - helping) < 8, e = Math.floor(view.r), k = 2 ** (view.r - e), off = c => Math.hypot(num(view.x - c.x, e) + q[0] * k, num(view.y - c.y, e) + q[1] * k) / 2 ** (c.s - e);
  const x = num(view.x, 0) + q[0] * 2 ** view.r, y = num(view.y, 0) + q[1] * 2 ** view.r;
  if (onSnowman(x, y)) return;                                                     // on the big snowman itself
  if (copy && bodyAt(view)[4] && off(copy) < 1.4) {                               // on or beside one that is already dressed
    const m = 2 ** (e - copy.s), dx = (num(view.x - copy.x, e) + q[0] * k) * m, dy = (num(view.y - copy.y, e) + q[1] * k) * m, co = Math.cos(copy.a), si = Math.sin(copy.a);
    if (!farInside(copy, view.r) || onSnowman(dx * co + dy * si, dy * co - dx * si)) return;
  }
  if (!inside || inside.area < SMALLEST ** 2 * .8) { if (inside || asked) note(TINY); return; }
  hunt = { it: copyClicked({ ...view }, q, REACH / half, Math.log2(SMALLEST / half)), born: performance.now(), late: 15000, say: 'Checking whether that is a snowman…', then: (got, tooSlow) => {
    if (got && got.small) { note(TINY); return; }
    if (!got) { note(tooSlow ? 'That one is too deep for me to check. Try another.' : 'That isn’t a snowman. Look for a round head on a heart-shaped body.'); return; }
    copy = got; recolour = true; helping = null; note(count(true) ? 'You found a snowman! ⛄' : 'That’s a snowman you’ve met before. ⛄');
  } };
};
const rise = () => { const was = moving; halt(); if (!was) { moving = -1; sync(); } };
const STANDING = { ...HOME, x: big(-.55, 0), r: HOME.r + .42 };
const home = () => { const up = look.pal === SNOW; flyTo(up ? STANDING : HOME); turnTo(up ? 90 : 0); };
const pts = new Map(); let pinch = null;
let press = null;                           // a press that may turn out to be a click
cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); press = pts.size || flight || moving || e.button ? null : { x: e.clientX, y: e.clientY, t: performance.now() }; pts.set(e.pointerId, unit(e)); pinch = null; halt(); });
cv.addEventListener('pointermove', e => {
  if (!pts.has(e.pointerId)) return; if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 5) return; press = null; const old = pts.get(e.pointerId), q = unit(e); pts.set(e.pointerId, q);
  if (pts.size === 1) { move(old[0] - q[0], old[1] - q[1]); return; }
  const [a, b] = [...pts.values()], mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], d = Math.max(.02, Math.hypot(a[0] - b[0], a[1] - b[1]));
  if (pinch) { move(pinch.mid[0] - mid[0], pinch.mid[1] - mid[1]); zoomAt(mid, Math.log2(pinch.d / d)); } pinch = { mid, d };
});
for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, e => { pts.delete(e.pointerId); pinch = null; if (press && t === 'pointerup' && performance.now() - press.t < 500) clicked(e); press = null; });
cv.addEventListener('wheel', e => { e.preventDefault(); if (flight || moving) halt(); const d = e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? 400 : 1); zoomAt(unit(e), Math.max(-1.2, Math.min(1.2, d * (e.ctrlKey ? .012 : .0035)))); }, { passive: false });
cv.addEventListener('dblclick', e => { const q = unit(e), m = 2 ** (view.r - Math.floor(view.r)); flyTo({ x: view.x + big(q[0] * m, Math.floor(view.r)), y: view.y + big(q[1] * m, Math.floor(view.r)), r: view.r - 3 }); });
addEventListener('keydown', e => {
  if (/^(INPUT)$/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key;
  const pan = { ArrowLeft: [-.18, 0], ArrowRight: [.18, 0], ArrowUp: [0, .18], ArrowDown: [0, -.18] }[k];
  if (pan) { halt(); move(...toPlane(pan)); } else if (k === '+' || k === '=') { halt(); zoomAt([0, 0], -.4); } else if (k === '-') { halt(); zoomAt([0, 0], .4); } else if (k === 'd' || k === 'D') dive(); else if (k === 'u' || k === 'U') rise(); else if (k === 'h' || k === 'H') home(); else if (k === '[' || k === ']') { spin = null; look.a = whole(look.a + (k === ']' ? 7.5 : -7.5)); touch(); } else if (k === 'Escape') halt(); else return;
  e.preventDefault();
});
$('dive').onclick = dive; $('rise').onclick = rise; $('home').onclick = home;
let held = false; $('depthr').addEventListener('pointerdown', () => held = true); addEventListener('pointerup', () => held = false);
$('depthr').oninput = e => { halt(); view.r = HOME.r - e.target.value ** 2 * (HOME.r - DEEPEST); touch(); };
const sideways = matchMedia('(min-width:561px) and (max-height:500px) and (orientation:landscape)');
const setFold = on => { $('depth').classList.toggle('folded', on); $('fold').setAttribute('aria-expanded', !on); $('fold').setAttribute('aria-label', on ? 'Open the side panel' : 'Fold the side panel into a bar'); };
$('fold').onclick = () => { const on = !$('depth').classList.contains('folded'); if (!on && sideways.matches) setPanel(false); setFold(on); };
sideways.addEventListener('change', () => { if (sideways.matches && !$('panel').hidden) setFold(true); });
const setPanel = open => { hideTip(); if (open && sideways.matches) setFold(true); $('panel').hidden = !open; $('menu').setAttribute('aria-expanded', open); };
$('menu').onclick = () => setPanel($('panel').hidden);
const drawPals = () => { $('pals').innerHTML = PALETTES.map(([n, , s], i) => `<button aria-label="${n}" title="${n}" aria-pressed="${i === look.pal}" ${i === SNOW ? 'class="snow" ' : ''}style="background:linear-gradient(100deg,${i === SNOW ? '#9fd3ea,#fff 35%,#fff 65%,#9fd3ea' : s.split(' ').join(',')})">${i === SNOW ? 'Snowman' : ''}</button>`).join(''); [...$('pals').children].forEach((b, i) => b.onclick = () => { pick(i); showLook(); $('pals').children[i].focus(); }); };
const pick = i => {                         // Snowman stands the set up; leaving it lays it down again
  const was = look.pal === SNOW; look.pal = i; if ((i === SNOW) === was) return;
  if (view.r > HOME.r - 1) home(); else turnTo(i === SNOW ? uprightOf(dressed()) : 0);
};
const showLook = () => { for (const k of ['bands', 'shift', 'relief', 'detail']) $(k).value = look[k]; $('cycle').checked = look.cycle; drawPals(); setPalette(); tally(); recolour = true; };
for (const k of ['bands', 'shift', 'relief']) $(k).oninput = e => { look[k] = +e.target.value; recolour = true; };
$('detail').oninput = e => { look.detail = +e.target.value; touch(); };
// Short explanations behind the (i) and ? buttons, each with a Wikipedia article. They open on hover, tap or Enter.
const ABOUT = {
  snowman: ['A proper snowman is a tiny copy of the whole set: a heart-shaped body, a round head and two hands. Round bulbs on their own don’t count.', 'Mandelbrot set'],
  bands: ['How many times the colours repeat from the outside to the edge of the set. More bands show finer steps.', 'Color gradient'],
  shift: ['Slides the colours along, so a different colour lands on each part of the picture.', 'Color gradient'],
  relief: ['Lights the picture from one side, as if it had hills and valleys. At zero it looks flat.', 'Terrain cartography'],
  detail: ['How many steps each point gets before it counts as inside the set. More steps draw thin parts better, but take longer.', 'Plotting algorithms for the Mandelbrot set'],
  cycle: ['Keeps moving the colours by itself, so they seem to flow. The shape stays still.', 'Color cycling'],
  angle: ['Turns the whole picture around the middle of the screen. Stand upright does it for you.', 'Rotation (mathematics)'],
};
let tipFor = null, tipTimer = 0;
const hideTip = () => { clearTimeout(tipTimer); if (tipFor) tipFor.setAttribute('aria-expanded', 'false'); tipFor = null; $('tip').hidden = true; };
const showTip = b => {
  if (tipFor === b) { clearTimeout(tipTimer); return; } hideTip(); tipFor = b; b.setAttribute('aria-expanded', 'true');
  const [words, article] = ABOUT[b.dataset.for], tip = $('tip'); $('tiptext').textContent = words; $('tiplink').textContent = 'Wikipedia: ' + article; $('tiplink').href = 'https://en.wikipedia.org/wiki/' + article.replace(/ /g, '_'); $('tiplink').setAttribute('aria-label', `Wikipedia: ${article} (opens in a new tab)`);
  b.after(tip); tip.hidden = false;         // next in the tab order
  const at = b.getBoundingClientRect(), { width: w, height: h } = tip.getBoundingClientRect(), box = $('depth').getBoundingClientRect();
  const floor = box.right > $('panel').getBoundingClientRect().left ? box.top : innerHeight;      // on phones the depth box covers the bottom of the panel
  tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, at.left + at.width / 2 - w / 2)) + 'px'; tip.style.top = (at.bottom + h > floor - 8 ? at.top - h + 6 : at.bottom - 6) + 'px';
};
const leaveTip = () => { clearTimeout(tipTimer); tipTimer = setTimeout(hideTip, 250); };
for (const b of document.querySelectorAll('.i')) {
  b.onpointerenter = e => { if (e.pointerType === 'mouse') showTip(b); }; b.onpointerleave = e => { if (e.pointerType === 'mouse') leaveTip(); };
  b.onclick = e => { if (e.pointerType === 'mouse') showTip(b); else if (tipFor === b) hideTip(); else showTip(b); };
}
$('tip').onpointerenter = () => clearTimeout(tipTimer); $('tip').onpointerleave = e => { if (e.pointerType === 'mouse') leaveTip(); };
new ResizeObserver(() => $('panel').style.setProperty('--depth', $('depth').offsetHeight + 'px')).observe($('depth'));
new ResizeObserver(() => { $('panel').style.scrollPaddingTop = $('pin').offsetHeight + 8 + 'px'; }).observe($('pin'));      // tabbing never lands behind the pinned part
$('panel').addEventListener('scroll', hideTip); addEventListener('resize', hideTip);
addEventListener('pointerdown', e => { if (tipFor && !$('tip').contains(e.target) && !tipFor.contains(e.target)) hideTip(); }, true);
$('panel').addEventListener('focusout', e => { if (tipFor && e.relatedTarget && !$('tip').contains(e.relatedTarget) && e.relatedTarget !== tipFor) hideTip(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && tipFor) { const b = tipFor; if ($('tip').contains(document.activeElement)) b.focus(); hideTip(); e.stopImmediatePropagation(); } }, true);
$('angle').oninput = e => { spin = null; look.a = whole(+e.target.value); touch(); };
$('quarter').onclick = () => turnTo((spin ? spin.from + spin.by : look.a) + 90); $('upright').onclick = () => turnTo(uprightOf(dressed()));
$('cycle').onchange = e => look.cycle = e.target.checked;

const L = LANDMARKS, at = (k, mag, dx) => ({ x: parse(L[k][0]), y: parse(L[k][1]), r: dx === undefined ? HOME.r - mag * Math.LOG2E * Math.LN10 : L[k][2] + dx });
const PLACES = [
  ['Seahorse Valley', { x: parse('-0.7453'), y: parse('0.1127'), r: -7.6 }, 0],
  ['Elephant Valley', { x: parse('0.2820'), y: parse('0.0100'), r: -6.6 }, 3],
  ['Seahorse spiral', at('seahorse', 5), 1],
  ['Three-armed star', at('star', 9), 7],
  ['Hidden copy', at('seahorse-mini40', 0, 1.2), 2, 554],
  ['Copy in the star', at('star-mini40', 0, 1.6), 5, 97],
  ['Deeper copy', at('whirl-mini90', 0, 1.4), 4, 819],
  ['Elephant copy, far down', at('elephant-mini90', 0, 1.4), 0, 398],
  ['Spiral at 10¹⁰⁰', at('elephant', 100), 1],
  ['The bottom, 10³⁰⁰', at('star', 300), 7],
];
$('places').innerHTML = PLACES.map(([n, p]) => `<button>${n}<small>${UP10((HOME.r - p.r) * Math.log10(2))}</small></button>`).join('');
function UP10(l) { return l < 4 ? Math.round(10 ** l).toLocaleString('en') + '×' : '10' + UP(Math.round(l)) + '×'; }
[...$('places').children].forEach((b, i) => b.onclick = () => { if (look.pal !== SNOW) look.pal = PLACES[i][2]; showLook(); const [, p, , n] = PLACES[i]; if (n) copy = { x: p.x, y: p.y, ...measure([p.x, p.y], n) }; if (n && look.pal === SNOW) turnTo(uprightOf(copy), .8); flyTo(PLACES[i][1]); if (phone) setPanel(false); });

/* ---------- Saving and sharing ---------- */
const pack = v => { const d = Math.max(6, Math.ceil((HOME.r - v.r) * Math.log10(2)) + 5); return `${text(v.x, Math.min(d, 316))} ${text(v.y, Math.min(d, 316))} ${v.r.toFixed(3)}`; };
const unpack = s => { const p = s.trim().split(/[\s,]+/); if (p.length !== 3) return null; const x = parse(p[0]), y = parse(p[1]), r = Number(p[2]); return x === null || y === null || p[2] === '' || !isFinite(r) ? null : { x, y, r }; };
let views = []; try { views = JSON.parse(localStorage.getItem('mandelbrot-views')) || []; } catch { views = []; }
const store = () => { try { localStorage.setItem('mandelbrot-views', JSON.stringify(views)); return true; } catch { return false; } };
const showSaved = () => {
  $('saved').textContent = ''; if (!views.length) { $('saved').innerHTML = '<p style="grid-column:1/-1;color:var(--mist)">Save a view to come back to it on this device.</p>'; return; }
  views.forEach((v, i) => {
    const p = unpack(String(v.at)); if (!p) return; const d = document.createElement('div'), b = document.createElement('button'), im = new Image(), x = document.createElement('button');
    im.src = /^data:image\/jpeg/.test(v.img) ? v.img : ''; im.alt = ''; const label = UP10((HOME.r - p.r) * Math.log10(2)); b.append(im, label); b.setAttribute('aria-label', 'Open view at ' + label);
    b.onclick = () => { Object.assign(look, { a: v.look.turn ? 90 : 0 }, v.look); if (v.copy) copy = { x: parse(v.copy.x), y: parse(v.copy.y), s: v.copy.s, a: v.copy.a, fit: v.copy.fit }; if (!PALETTES[look.pal]) look.pal = 0; showLook(); flyTo(p); if (phone) setPanel(false); };
    x.className = 'x'; x.innerHTML = '<i>×</i>'; x.setAttribute('aria-label', 'Delete this view'); x.onclick = () => { views.splice(i, 1); store(); showSaved(); }; d.append(b, x); $('saved').append(d);
  });
};
$('save').onclick = () => {
  present(); const c = document.createElement('canvas'); c.width = 300; c.height = 200; const s = Math.max(300 / W, 200 / H), w = W * s, h = H * s; c.getContext('2d').drawImage(cv, (300 - w) / 2, (200 - h) / 2, w, h);
  views.unshift({ at: pack(view), look: { ...look }, copy: copy && { x: text(copy.x, 316), y: text(copy.y, 316), s: copy.s, a: copy.a, fit: copy.fit }, img: c.toDataURL('image/jpeg', .8) }); views.splice(24); note(store() ? 'View saved on this device.' : 'This browser blocks storage, so the view lasts until you close the page.'); showSaved();
};
$('copy').onclick = async () => { $('goto').value = pack(view); note(await copyFrom($('goto')) ? 'Location copied.' : 'Copy the selected text in the location box.'); };
$('goform').onsubmit = e => { e.preventDefault(); const p = unpack($('goto').value); if (!p) { note('That is not a location. Paste the three numbers from Copy location.'); return; } flyTo(p); if (phone) setPanel(false); };

// Opening a shared link: put on its look, float in to the place, then the greeting and fireworks.
let party = null;
// Short links to cards worth posting: the address ends in #2027 instead of the whole card.
const CARDS = { '#2027': '#s=nD6t-pAbMRKTZd9lvwW060sTQXqtG5bfxEy-i0i7szz_JQfxOkyytoG-nA4ld3zEHGrJjYKNsLz8-l8RPA9-tiY5VFcNbPYVe8u1aThFNMdCVBef4lcGttBYVP2ucFhsKvYtlXS2-XDpO-42-w2iFC97NzGZVm6BBQec3GrwzA' };
const cardIn = hash => CARDS[hash] || (hash.startsWith('#s=') ? hash : '');
const openLink = async hash => {
  const got = await decodeShare(hash); if (!got) { note('This share link is damaged, so it could not be opened.'); return false; }
  const { look: l, copy: c } = got.state; let { x, y, r } = got.state;
  halt(); spin = null; Object.assign(look, l); copy = c; setPanel(false); if (party) party.stop();
  party = startParty({ host: $('room'), message: rude(got.message) ? '' : got.message, onExplore: () => { if (!phone || sideways.matches) setPanel(true); }, onClose: () => { party = null; } });
  // Explore opens Controls, except on an upright phone, where they would cover the snowman.
  // Frame the shared spot in the space the card leaves free.
  const { width: w, height: h } = $('room').getBoundingClientRect(), taken = Math.min(h * .45, document.querySelector('.party').getBoundingClientRect().bottom), small = Math.min(w, h);
  r = clampR(r + Math.log2(small / Math.min(w, h - taken))); const e = Math.floor(r), [dx, dy] = toPlane([0, taken / small]), k = 2 ** (r - e); x += big(dx * k, e); y += big(dy * k, e);
  Object.assign(view, { x, y, r: smooth ? Math.max(r, Math.min(HOME.r + .6, r + 5)) : r }); showLook(); touch(); if (smooth) flyTo({ x, y, r });
  return true;
};
// Wait for a sharp picture, then copy it along with where the snowman stands in it. Other colours show the whole view.
$('to-photo').onclick = () => { halt(); const n = look.pal === SNOW ? met.size : 0; openPhoto((async () => {
  for (let i = 0; i < 100 && !(shown && shown.version === version && !shown.coarse && !job && !spin); i++) await new Promise(done => setTimeout(done, 50));
  present(); if (!n) return drawPhoto(cv, { x: W / 2, y: H / 2, unit: Infinity }, 0);
  const c = dressed(), e = Math.floor(view.r), k = 2 ** (view.r - e), [co, si] = rot(look.a), qx = num(c.x - view.x, e) / k, qy = num(c.y - view.y, e) / k, m = Math.min(W, H) / 2;
  const x = W / 2 + (qx * co + qy * si) * m, y = H / 2 - (qy * co - qx * si) * m, seen = x > 0 && x < W && y > 0 && y < H;
  return drawPhoto(cv, seen ? { x, y, unit: 2 ** (c.s - view.r) * m } : { x: W / 2, y: H / 2, unit: m }, n);
})(), n); };
$('music').onclick = () => $('music').setAttribute('aria-pressed', music.toggle());
for (const b of document.querySelectorAll('.send')) b.onclick = () => openShare({
  getState: ({ upright }) => ({ ...view, look: { ...look, a: upright ? uprightOf(dressed()) : look.a }, copy }),
  onOpen: openLink,
});
addEventListener('hashchange', () => { const card = cardIn(location.hash); if (card) openLink(card); });

// Once per device, a phone held upright is told that sideways shows more. Turning it takes the tip away.
const suggestTurn = () => {
  const upright = matchMedia('(max-width:560px) and (orientation:portrait) and (pointer:coarse)'); let told = false; try { told = !!localStorage.getItem('turn-tip'); } catch { }
  if (told || !upright.matches) return;
  setTimeout(() => {
    if (!upright.matches || !$('note').hidden || !$('panel').hidden || document.querySelector('dialog[open]')) return;
    const words = 'Turn your phone sideways for a wider view.'; note(words, 6000); try { localStorage.setItem('turn-tip', '1'); } catch { }
    upright.addEventListener('change', () => { if ($('note').textContent === words) $('note').hidden = true; }, { once: true });
  }, 3500);
};
const boot = async saved => {
  const raw = Uint8Array.from(atob(ENGINE), c => c.charCodeAt(0));
  blood = (await WebAssembly.instantiate(raw, {})).instance.exports; blood.__wasm_call_ctors();
  const p = saved && saved.at && unpack(saved.at); if (p) { Object.assign(view, p); Object.assign(look, saved.look); }
  else if (location.hash === '#snowman' || location.hostname.startsWith('snowman.')) { look.pal = SNOW; look.a = 90; Object.assign(view, STANDING); }
  setPanel(!phone); showLook(); showSaved(); resize(); new ResizeObserver(resize).observe(cv); requestAnimationFrame(frame);
  if (!p && cardIn(location.hash)) openLink(cardIn(location.hash));
  else suggestTurn();
};
const begin = d => boot(d).catch(e => { $('fail').textContent = 'The explorer could not start: ' + e.message; $('fail').hidden = false; });
const hot = window.claude && window.claude.hot;
if (hot && hot.snapshot) hot.snapshot(() => ({ at: pack(view), look }));
if (hot && hot.ready) hot.ready(begin); else begin(hot && hot.data);
