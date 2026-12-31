// Round-trip and damage tests for share links: node --test tools/check-links.mjs
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
const t = p => readFileSync(new URL('../src/' + p, import.meta.url), 'utf8'), app = t('app.js');
const need = app.split('\n').filter(l => /^const (F|shl|big|num) ?=/.test(l)).join('\n');
const { encodeShare, decodeShare, big, F } = new Function(`${need}\nconst PALETTES = Array(9);\n${t('link.js')}\nreturn { encodeShare, decodeShare, big, F };`)();
const at = (r, dx = 0) => { const e = Math.floor(r), x = big(-1.7548776662466927, 0) + big(.3371, e), y = big(.0123456789, 0) - big(.777, e); return { x, y, r, look: { pal: 8, bands: .6, shift: .08, relief: .55, detail: 0, cycle: false, a: 114.3 }, copy: { x: x + big(.1 + dx, e), y, s: r - 1.4, a: -2.1 } }; };
const gap = (a, b, r) => Math.abs(Number((a - b) * 1000000n / big(1, Math.floor(r)))) / 1e6;
for (const r of [.8, -5.2, -80.33, -500, -1000]) test('place survives at 2^' + r, async () => {
  const s = at(r), message = 'Happy new year ⛄🎆\nسال نو مبارک 新年快乐', h = await encodeShare({ state: s, message }), g = await decodeShare(h);
  console.log(r, 'link characters:', h.length); assert.match(h, /^#s=[\w-]+$/); assert.equal(g.message, message);
  for (const [a, b] of [[g.state.x, s.x], [g.state.y, s.y], [g.state.copy.x, s.copy.x], [g.state.copy.y, s.copy.y]]) assert.ok(gap(a, b, r) < 2e-4, 'off by ' + gap(a, b, r));
  assert.ok(Math.abs(g.state.r - r) < 2e-4 && Math.abs(g.state.copy.s - s.copy.s) < 2e-4); assert.ok(Math.abs(g.state.look.a - 114.3) < .01); assert.ok(Math.abs(Math.sin(g.state.copy.a - s.copy.a)) < 1e-3);
});
test('the fit of the outfit survives', async () => {
  const s = at(-9); s.copy.fit = [.12, -.03, .4, -1.7]; const g = await decodeShare(await encodeShare({ state: s, message: 'hi' }));
  g.state.copy.fit.forEach((v, i) => assert.ok(Math.abs(v - s.copy.fit[i]) < 1e-4)); assert.equal(g.message, 'hi');
});
test('message is cleaned, capped and not readable', async () => {
  const s = at(-9), go = async message => (await decodeShare(await encodeShare({ state: s, message }))).message;
  assert.equal(await go('a' + '🎉'.repeat(300)), 'a' + '🎉'.repeat(199)); assert.equal(await go(' \u202Ehi\u0007 \n'), 'hi'); assert.equal(await go(undefined), '');
  assert.ok(!Buffer.from((await encodeShare({ state: s, message: 'hello there' })).slice(3), 'base64url').toString('latin1').includes('hello'));
});
test('a copy that is far away is left out', async () => { const g = await decodeShare(await encodeShare({ state: at(-9, 500), message: '' })); assert.equal(g.state.copy, null); });
test('damaged links give null', async () => {
  const h = await encodeShare({ state: at(-30), message: 'hello' });
  for (const bad of [undefined, null, '', '#', '#s=', '#s=A', '#s=!!', '#snowman', h.slice(0, -4), h + 'AAAA', '#s=' + 'A'.repeat(5000), h.slice(0, 20) + (h[20] === 'A' ? 'B' : 'A') + h.slice(21)]) assert.equal(await decodeShare(bad), null);
  for (let i = 0; i < 3000; i++) await decodeShare('#s=' + Buffer.from(Array.from({ length: i % 90 }, () => Math.random() * 256)).toString('base64url'));
});
test('HTML in a message stays ordinary characters', async () => {
  for (const m of ['<img src=x onerror=alert(1)>', '<script>alert(1)</script>', '&lt;b&gt;', '"><svg onload=alert(1)>', 'javascript:alert(1)']) assert.equal((await decodeShare(await encodeShare({ state: at(-9), message: m }))).message, m);
});
test('messages only reach the page as text', () => { for (const f of ['party.js', 'link.js']) assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(/.test(t(f)), f); });
