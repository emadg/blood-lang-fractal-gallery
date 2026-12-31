/* ---------- Music ---------- */
// A slow music box that makes itself up as it goes. Every note is computed here, so there is no recording to load
// or license. Four chords go round; the notes above them are picked at random but fall in the same gentle rhythm.
const CHORDS = [[48, 55, 64, 67, 71, 74], [45, 52, 60, 64, 67, 72], [41, 48, 60, 65, 69, 72], [43, 50, 62, 67, 69, 74]], BEAT = .5, BAR = 8 * BEAT;
const RHYTHM = [.95, .15, .5, .25, .8, .2, .5, .1];
const tone = (ctx, out, note, at, loud, long, parts) => {
  for (const [times, share] of parts) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = 440 * 2 ** ((note - 69) / 12) * times;
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(loud * share, at + (long > 3 ? 1.2 : .008)); g.gain.exponentialRampToValueAtTime(.0001, at + long / Math.sqrt(times));
    o.connect(g).connect(out); o.start(at); o.stop(at + long + .1);
  }
};
const BELL = [[1, 1], [2, .22], [4.02, .07]];
const playBar = (ctx, out, bar, at) => {
  const c = CHORDS[bar % 4]; tone(ctx, out, c[0], at, .16, BAR * 1.3, [[1, 1], [2, .25]]); tone(ctx, out, c[1], at, .09, BAR * 1.3, [[1, 1]]);
  RHYTHM.forEach((chance, i) => { if (Math.random() < chance) tone(ctx, out, c[2 + Math.floor(Math.random() * 4)] + (Math.random() < .3 ? 24 : 12), at + i * BEAT + Math.random() * .02, .13 + Math.random() * .07, 2.4, BELL); });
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
    chime: () => { if (timer) [72, 76, 79, 84].forEach((n, i) => tone(ctx, room.into, n + 12, ctx.currentTime + .05 + i * .11, .16, 1.8, BELL)); },
    state: () => ({ on, playing: !!timer, ctx: ctx && ctx.state, loud: room ? room.out.gain.value : 0 }),
  };
})();
