/* ---------- Share links ---------- */
// A link holds the place, look, dressed copy and message as packed bytes: the place is cut to the digits its
// depth needs, the message is deflated when that is shorter, and the lot is scrambled with a checksum as the key.
// That keeps the message from being readable at a glance. It is not encryption.
const LINK_MAX = 4000, MESSAGE_MAX = 200;
const KNOBS = { bands: [-2, 4], shift: [0, 1], relief: [0, 1], detail: [-2, 3] };
const tidy = m => [...String(m ?? '').replace(/\r\n?/g, '\n').replace(/[\x00-\x09\x0B-\x1F\x7F-\x9F\u202A-\u202E\u2066-\u2069]/g, '').trim()].slice(0, MESSAGE_MAX).join('');
const pour = async (bytes, through) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(through)).arrayBuffer());
const sumOf = b => { let h = 0x811c9dc5; for (const x of b) h = Math.imul(h ^ x, 0x01000193); return (h ^ h >>> 16) & 65535; };
const scramble = (b, key) => { let s = key * 65537 + 1 >>> 0; return b.map(x => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return x ^ s & 255; }); };
const putInt = (out, v, n) => { v = BigInt.asUintN(n * 8, v); for (let i = n - 1; i >= 0; i--) out.push(Number(v >> BigInt(i * 8) & 255n)); };
const placeBytes = r => Math.ceil((Math.max(0, -r) + 16) / 8) + 1;

const encodeShare = async ({ state, message }) => {
  const { x, y, r, look, copy } = state, out = [], int = (v, n) => putInt(out, BigInt(Math.round(v)), n), turn = a => int((a % 360 + 360) % 360 / 360 * 65536 % 65536, 2);
  const n = placeBytes(Math.round(r * 4096) / 4096), cut = BigInt(F - (n - 1) * 8), at = v => putInt(out, v >> cut, n), rel = v => num(v, Math.floor(r));
  const dx = copy ? rel(copy.x - x) : 0, dy = copy ? rel(copy.y - y) : 0, near = copy && Math.max(Math.abs(dx), Math.abs(dy)) < 100, fit = near && copy.fit && copy.fit.every(v => Math.abs(v) < 3.9);
  const words = new TextEncoder().encode(tidy(message)); let body = words, packed = false;
  if (words.length) { const z = await pour(words, new CompressionStream('deflate-raw')); if (z.length < words.length) { body = z; packed = true; } }
  out.push(2 << 4 | (look.cycle ? 1 : 0) | (near ? 2 : 0) | (packed ? 4 : 0) | (fit ? 8 : 0), look.pal);
  for (const k in KNOBS) int((look[k] - KNOBS[k][0]) / (KNOBS[k][1] - KNOBS[k][0]) * 255, 1);
  turn(look.a); int(r * 4096, 3); at(x); at(y);
  if (near) { int(dx * 65536, 3); int(dy * 65536, 3); int(copy.s * 4096, 3); turn(copy.a * 180 / Math.PI); if (fit) for (const v of copy.fit) int(v * 8192, 2); }
  const all = Uint8Array.from([...out, ...body]), key = sumOf(all);
  return '#s=' + btoa(String.fromCharCode(key >> 8, key & 255, ...scramble(all, key))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

// Links come from strangers: anything damaged or out of range gives null.
const decodeShare = async hash => {
  try {
    const b64 = typeof hash === 'string' && hash.length <= LINK_MAX && /^#s=([\w-]+)$/.exec(hash)?.[1]; if (!b64) return null;
    const raw = Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)), key = raw[0] << 8 | raw[1], b = scramble(raw.slice(2), key);
    if (sumOf(b) !== key || b[0] >> 4 !== 2) return null;
    let i = 0; const big_ = n => { if (i + n > b.length) throw 0; let v = 0n; for (let k = 0; k < n; k++) v = v << 8n | BigInt(b[i++]); return v; };
    const uint = n => Number(big_(n)), int = n => Number(BigInt.asIntN(n * 8, big_(n)));
    const flags = uint(1), look = { pal: uint(1), cycle: !!(flags & 1) }; if (look.pal >= PALETTES.length) return null;
    for (const k in KNOBS) look[k] = KNOBS[k][0] + uint(1) / 255 * (KNOBS[k][1] - KNOBS[k][0]);
    look.a = uint(2) / 65536 * 360; const r = int(3) / 4096; if (r < DEEPEST || r > 4) return null;
    const n = placeBytes(r), cut = BigInt(F - (n - 1) * 8), at = () => BigInt.asIntN(n * 8, big_(n)) << cut, x = at(), y = at(); if (x > 4n * ONE || x < -4n * ONE || y > 4n * ONE || y < -4n * ONE) return null;
    let copy = null;
    if (flags & 2) { const e = Math.floor(r), dx = int(3) / 65536, dy = int(3) / 65536, s = int(3) / 4096, a = uint(2) / 65536 * 2 * Math.PI; if (s > 4 || s < DEEPEST - 40) return null; copy = { x: x + big(dx, e), y: y + big(dy, e), s, a }; if (flags & 8) copy.fit = [int(2), int(2), int(2), int(2)].map(v => v / 8192); }
    let body = b.slice(i); if (flags & 4) body = await pour(body, new DecompressionStream('deflate-raw'));
    return { state: { x, y, r, look, copy }, message: tidy(new TextDecoder('utf-8', { fatal: true }).decode(body)) };
  } catch { return null; }
};
