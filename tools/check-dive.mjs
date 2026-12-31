// Dive tests: node --test tools/check-dive.mjs
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
const t = p => readFileSync(new URL('../src/' + p, import.meta.url), 'utf8');
const need = t('app.js').split('\n').filter(l => /^const (F|shl|big|num) ?=/.test(l)).join('\n').replace(', DEEPEST = -1000', '');
const { F, big, settle, field, centre, sizeOf, findCopy, copyHere, copyClicked, onSnowman, farInside } = new Function(`${need}\nconst DEEPEST = -1000;\n${t('dive.js')}\nreturn { F, big, settle, field, centre, sizeOf, findCopy, copyHere, copyClicked, onSnowman, farInside };`)();
const nucleus = (x, y, n, P = 200) => { const f = field(P), sh = BigInt(F - P); return settle(centre(f, [big(x, 0) >> sh, big(y, 0) >> sh], n, 12 - P)); };
test('tells snowmen from round bulbs', () => {
  for (const [x, y, n] of [[0, 0, 1], [-1.7549, 0, 3], [-.1565, 1.0323, 4], [-1.9408, 0, 4]]) assert.ok(settle(sizeOf(nucleus(x, y, n), n, 200)), `${x} ${y} is a snowman`);
  for (const [x, y, n] of [[-1, 0, 2], [-.1226, .7449, 3], [.2823, .5301, 4], [-1.3107, 0, 4], [-.5044, .5628, 5]]) assert.equal(settle(sizeOf(nucleus(x, y, n), n, 200)), null, `${x} ${y} is a bulb`);
});
test('dresses nothing at the two reported places', () => {
  for (const [x, y, r] of [[-.6646106, -.3294943, -4.301], [.3251363, -.5648781, -5.981]]) { const spots = []; for (let i = -8; i <= 8; i++) for (let j = -8; j <= 8; j++) spots.push([i / 8, j / 8]); assert.equal(settle(copyHere({ x: big(x, 0), y: big(y, 0), r }, spots)), null); }
});
test('dresses the big copy at -1.7549', () => { const got = settle(copyHere({ x: big(-1.7549, 0), y: 0n, r: -5.2 }, [[0, 0], [.1, .1], [-.1, .1], [.2, 0]])); assert.ok(got && Math.abs(got.s + 5.7) < .6 && got.fit, JSON.stringify(got && got.s)); });
test('finds one snowman inside another, six times over', () => {
  const spots = []; for (let i = -9; i <= 9; i++) for (let j = -9; j <= 9; j++) spots.push([i / 11 + .013, j / 11 + .007]);
  let v = { x: big(-.65, 0), y: 0n, r: .38 };
  for (let k = 0; k < 6; k++) { const got = settle(findCopy(v, spots), 9000); assert.ok(got, `nothing at depth ${k}`); assert.ok(got.s < v.r - 4 && got.s >= v.r - Math.max(24, -1.2 * v.r)); v = { x: got.x, y: got.y, r: got.s + 1.4 }; }
});
test('a click finds a snowman only where one was clicked', () => {
  const here = (x, y, r) => ({ x: big(x, 0), y: big(y, 0), r }), hit = (v, q) => settle(copyClicked(v, q), 9000);
  for (const q of [[0, 0], [-.3, .1], [-.6, 0]]) assert.ok(hit(here(-1.7549, 0, -5.2), q), 'body or head at ' + q);      // the big copy
  assert.equal(hit(here(-1.7549, 0, -5.2), [.9, .9]), null);                                                            // empty space
  assert.equal(hit(here(-.6646106, -.3294943, -4.301), [-.35, .2]), null);                                              // a round bulb
  const c = nucleus(-1.7549, 0, 3), v = { x: c[0] << BigInt(F - 200), y: c[1] << BigInt(F - 200), r: -3 }; assert.ok(hit(v, [0, 0]));      // small on screen
  assert.deepEqual(hit({ ...v, r: 1 }, [0, 0]), { small: true });                                                                      // too small to see
});
test('finds small snowmen right beside a bigger one', () => {
  const at = s => { const [i, f] = s.replace('-', '').split('.'), v = (BigInt(i + f) << BigInt(F)) / 10n ** BigInt(f.length); return s[0] === '-' ? -v : v; };
  const spots = []; for (let i = -8; i <= 8; i++) for (let j = -8; j <= 8; j++) spots.push([i / 10, j / 10]);
  let bigger = settle(copyHere({ x: big(-1.7549, 0), y: 0n, r: -5.2 }, [[0, 0], [.1, .1], [-.1, .1], [.2, 0]]));
  for (const [x, y, r] of [['-1.76545021056', '0.01130220360', -17.541], ['-1.7654489137164', '0.0113044304365', -25.5]]) {
    const v = { x: at(x), y: at(y), r }; assert.ok(farInside(bigger, r), 'looks for another one');
    const here = settle(copyHere(v, spots)), hit = settle(copyClicked(v, [0, 0]), 9000); assert.ok(here && hit && !hit.small, x); assert.equal(here.n, hit.n); assert.ok(!farInside(here, r), 'then keeps it'); bigger = here;
  }
  assert.ok(onSnowman(0, 0) && onSnowman(-1, 0) && !onSnowman(-.1226, .7449) && !onSnowman(.4, 0));
});
