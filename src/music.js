/* ---------- Music ---------- */
// "Auld Lang Syne", a traditional tune, on a slow music box. Every note is computed here, so there is no recording to
// load or license. Each bar is [low notes, [beat, melody note], ...]; the note on beat 3 leads into the next bar.
const BEAT = .8, BAR = 4 * BEAT, F_ = [41, 53, 57, 60], C_ = [36, 52, 55, 58], B_ = [46, 53, 58, 62], G_ = [38, 53, 58, 60];
const line = (low, a, b, c, d) => [low, [0, a], [1.5, b], [2, c], [3, d]];
const VERSE = [line(F_, 65, 65, 65, 69), line(C_, 67, 65, 67, 69), line(F_, 65, 65, 69, 72), [B_, [0, 74], [3, 74]]];
const CLOSE = [line(F_, 72, 69, 69, 65), line(C_, 67, 65, 67, 69), line(G_, 65, 62, 62, 60)];
const TUNE = [[F_, [3, 60]], ...VERSE, ...CLOSE, [F_, [0, 65], [3, 74]], line(F_, 72, 69, 69, 65), line(C_, 67, 65, 67, 74), line(F_, 72, 69, 69, 72), [B_, [0, 74], [3, 74]], ...CLOSE, [F_, [0, 65]], [F_]];
const tone = (ctx, out, note, at, loud, long, parts) => {
  for (const [times, share] of parts) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = 440 * 2 ** ((note - 69) / 12) * times;
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(loud * share, at + (long > 3 ? 1.2 : .008)); g.gain.exponentialRampToValueAtTime(.0001, at + long / Math.sqrt(times));
    o.connect(g).connect(out); o.start(at); o.stop(at + long + .1);
  }
};
const BELL = [[1, 1], [2, .22], [4.02, .07]];
const playBar = (ctx, out, bar, at) => {
  const [low, ...notes] = TUNE[bar % TUNE.length]; tone(ctx, out, low[0], at, .12, BAR * 1.2, [[1, 1], [2, .25]]);
  low.slice(1).forEach((n, i) => tone(ctx, out, n + 12, at + (i + 1) * BEAT, .045, 2.6, BELL));
  for (const [beat, n] of notes) tone(ctx, out, n + 12, at + beat * BEAT + Math.random() * .015, .17 + Math.random() * .03, 2.8, BELL);
};
const makeRoom = (ctx, loud) => {           // the quiet echo everything is played through
  const into = ctx.createGain(), soft = ctx.createBiquadFilter(), out = ctx.createGain(), echo = ctx.createDelay(1), back = ctx.createGain(), wet = ctx.createGain();
  soft.type = 'lowpass'; soft.frequency.value = 3200; echo.delayTime.value = BEAT * .75; back.gain.value = .42; wet.gain.value = .4; out.gain.value = loud;
  into.connect(soft).connect(out).connect(ctx.destination); soft.connect(echo).connect(back).connect(echo); echo.connect(wet).connect(out); return { into, out };
};
const LOUD = .42;
const music = (() => {
  let ctx = null, room, timer = 0, bar = 0, next = 0, on = false, here = true, rest = 0;
  const fill = () => { if (next < ctx.currentTime) next = ctx.currentTime + .15; while (next < ctx.currentTime + 1.5) { playBar(ctx, room.into, bar++, next); next += BAR; } };
  const fade = (to, time) => { const g = room.out.gain, t = ctx.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(to, t + time); };
  const update = () => {
    const play = on && here && !document.hidden; clearTimeout(rest);
    if (play) { if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); room = makeRoom(ctx, 0); } ctx.resume(); fade(LOUD, 1.5); if (!timer) { fill(); timer = setInterval(fill, 400); } }
    else if (ctx) { clearInterval(timer); timer = 0; fade(0, .5); rest = setTimeout(() => ctx.suspend(), 600); }
  };
  document.addEventListener('visibilitychange', update);
  return {
    toggle: () => { on = !on; update(); return on; },
    show: yes => { if (yes !== here) { here = yes; update(); } },      // the music belongs to the Snowman theme
    chime: () => { if (timer) [65, 69, 72, 77].forEach((n, i) => tone(ctx, room.into, n + 24, ctx.currentTime + .05 + i * .11, .16, 1.8, BELL)); },
    state: () => ({ on, playing: !!timer, ctx: ctx && ctx.state, loud: room ? room.out.gain.value : 0 }),
  };
})();
