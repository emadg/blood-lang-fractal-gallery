/* ---------- New Year greeting ---------- */
const startParty = ({ host, message, onExplore, onClose }) => {
  const MAX = 900, TAU = Math.PI * 2, STILL = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const COLOURS = ['#ffd27a', '#ff6f61', '#fffaf0', '#9fdcff', '#7dffb2'], [GOLD, CORAL, WHITE, ICE, GREEN] = [0, 1, 2, 3, 4];
  // drag (1/s), sink (terminal fall speed in radii/s), life (s), trail sample step (s), radius
  const KINDS = [
    { drag: 2.2, sink: .16, life: 1.7, step: .028, size: 1, colours: [GOLD, CORAL, GREEN, ICE] },     // peony
    { drag: 2.4, sink: .14, life: 1.6, step: .03, size: .95, colours: [GREEN, CORAL, WHITE, ICE] },   // ring
    { drag: 1.3, sink: .55, life: 3, step: .12, size: .85, colours: [GOLD] },                         // willow
    { drag: 2.6, sink: .08, life: 2, step: .02, size: 1.1, colours: [ICE, WHITE] },                   // snowflake
  ];
  const [x, y, vx, vy, age, life, drag, sink, step, since] = Array.from({ length: 10 }, () => new Float32Array(MAX));
  const past = new Float32Array(MAX * 8), colour = new Uint8Array(MAX);
  const free = Int16Array.from({ length: MAX }, (_, i) => i), next = new Int16Array(MAX), first = new Int16Array(COLOURS.length * 4);
  const rockets = Array.from({ length: 24 }, () => ({ on: false }));
  let spare = MAX, w = 0, h = 0, raf = 0, last = null, clock = 0, due = 2, closing = false, done = false, dirty = false, seed = 1;
  let rnd = Math.random;
  const rand = (a, b) => a + rnd() * (b - a);
  const pick = list => list[rnd() * list.length | 0];

  const el = (tag, props, ...kids) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...kids);
    return node;
  };
  const canvas = el('canvas', { className: 'party-sky' });
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  const more = el('button', { type: 'button', className: 'party-more', textContent: 'More fireworks' });
  const explore = el('button', { type: 'button', textContent: 'Explore' });
  const charm = emoji => { const s = el('span', { className: 'party-charm', textContent: emoji }); s.setAttribute('aria-hidden', 'true'); return s; };
  const text = String(message ?? '');
  const note = text.trim() ? el('p', { textContent: text, dir: 'auto' }) : null;
  const card = el('section', { className: 'party' },
    el('h2', {}, charm('🎆'), 'Happy New Year 2027', charm('🎉')), ...note ? [el('div', { className: 'party-note' }, charm('⛄'), note, charm('✨'))] : [], el('div', { className: 'party-buttons' }, more, explore));
  card.setAttribute('aria-label', 'New Year greeting');
  // the explorer listens for arrows and letters on window; keys used on the card must not move the map
  card.addEventListener('keydown', e => e.stopPropagation());

  const burst = (kind, cx, cy) => {
    const k = KINDS[kind], r = Math.max(60, Math.min(220, Math.min(w, h) * .19)) * k.size * rand(.8, 1.15);
    const main = pick(k.colours), turn = rand(0, TAU), shots = [];
    const shot = (angle, reach, c = main) => shots.push([Math.cos(angle) * reach, Math.sin(angle) * reach, c]);
    if (kind === 3) {
      for (let arm = 0; arm < 6; arm++) {
        const a = turn + arm * TAU / 6;
        for (let j = 1; j <= 10; j++) shot(a, j / 10);
        for (const [at, len] of [[.5, .3], [.75, .2]]) for (const side of [-1, 1]) for (let j = 1; j <= 3; j++) {
          const b = a + side * TAU / 6, d = len * j / 3;
          shots.push([Math.cos(a) * at + Math.cos(b) * d, Math.sin(a) * at + Math.sin(b) * d, WHITE]);
        }
      }
    } else if (kind === 1) {
      const squash = rand(.4, 1), cos = Math.cos(turn), sin = Math.sin(turn);
      for (let i = 0; i < 60; i++) {
        const px = Math.cos(i * TAU / 60), py = Math.sin(i * TAU / 60) * squash;
        shots.push([px * cos - py * sin, px * sin + py * cos, main]);
      }
    } else {
      const n = kind ? 70 : 96;
      for (let i = 0; i < n; i++) {
        const core = !kind && i % 5 === 0;
        shot(rand(0, TAU), Math.sqrt(1 - rand(-1, 1) ** 2) * (core ? .5 : rand(.92, 1.05)), core ? WHITE : main);
      }
    }
    // near the cap, thin the whole shape evenly instead of cutting part of it off
    const total = shots.length, room = Math.min(total, spare);
    shots.forEach(([dx, dy, c], n) => {
      if (Math.floor((n + 1) * room / total) === Math.floor(n * room / total)) return;
      const i = free[--spare];
      x[i] = cx; y[i] = cy; vx[i] = dx * r * k.drag; vy[i] = dy * r * k.drag;
      age[i] = since[i] = 0; life[i] = k.life * rand(.88, 1.12);
      drag[i] = k.drag; sink[i] = k.sink * r; step[i] = k.step; colour[i] = c;
      for (let j = 0; j < 8; j += 2) { past[i * 8 + j] = cx; past[i * 8 + j + 1] = cy; }
    });
  };

  const launch = (delay = 0, kind = rnd() * 4 | 0) => {
    const r = rockets.find(r => !r.on);
    if (!r) return;
    // mostly to the sides; the middle belongs to the snowman and only gets high bursts
    const middle = rnd() < .2, side = rnd() < .5;
    const tx = w * (middle ? rand(.38, .62) : side ? rand(.08, .34) : rand(.66, .92));
    const ty = h * (middle ? rand(.14, .24) : rand(.2, .56));
    Object.assign(r, { on: true, kind, t: -delay, time: rand(.85, 1.3), x0: tx + w * rand(-.08, .08), y0: h + 8, x1: tx, y1: ty });
  };
  const volley = (n, gap) => { for (let i = 0; i < n; i++) launch(i * gap, i % 4); };

  const advance = dt => {
    for (const r of rockets) {
      if (!r.on) continue;
      r.t += dt;
      if (r.t >= r.time) { r.on = false; burst(r.kind, r.x1, r.y1); }
    }
    for (let i = 0; i < MAX; i++) {
      if (!life[i]) continue;
      if ((age[i] += dt) >= life[i]) { life[i] = 0; free[spare++] = i; continue; }
      const k = drag[i], e = Math.exp(-k * dt), gone = (1 - e) / k, rel = vy[i] - sink[i];
      x[i] += vx[i] * gone; y[i] += sink[i] * dt + rel * gone;
      vx[i] *= e; vy[i] = sink[i] + rel * e;
      if ((since[i] += dt) >= step[i]) {
        const p = i * 8;
        since[i] = 0;
        past.copyWithin(p + 2, p, p + 6);
        past[p] = x[i]; past[p + 1] = y[i];
      }
    }
  };

  const stroke = (style, width, alpha) => {
    ctx.strokeStyle = style; ctx.lineWidth = width; ctx.globalAlpha = alpha; ctx.stroke();
  };
  const busy = () => spare < MAX || rockets.some(r => r.on && r.t >= 0);

  const draw = () => {
    const active = busy();
    if (!active && !dirty) return;
    dirty = active;
    ctx.clearRect(0, 0, w + 2, h + 2);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = ctx.lineJoin = 'round';

    first.fill(-1);
    for (let i = 0; i < MAX; i++) {
      if (!life[i]) continue;
      const spent = age[i] / life[i];
      let alpha = Math.min(1, (1 - spent) * 2.2);
      if (spent > .62 && Math.sin(i * 7.3 + age[i] * 38) < 0) alpha *= .2; // twinkle
      const key = colour[i] * 4 + Math.max(0, Math.ceil(alpha * 4) - 1);
      next[i] = first[key]; first[key] = i;
    }
    first.forEach((head, key) => {
      if (head < 0) return;
      const c = COLOURS[key >> 2], alpha = (key % 4 + 1) / 4;
      ctx.beginPath();
      for (let i = head; i >= 0; i = next[i]) {
        const p = i * 8;
        ctx.moveTo(past[p + 2], past[p + 3]); ctx.lineTo(past[p + 4], past[p + 5]); ctx.lineTo(past[p + 6], past[p + 7]);
      }
      stroke(c, 1.5, alpha * .45);
      ctx.beginPath();
      for (let i = head; i >= 0; i = next[i]) {
        const p = i * 8;
        ctx.moveTo(x[i], y[i]); ctx.lineTo(past[p], past[p + 1]); ctx.lineTo(past[p + 2], past[p + 3]);
      }
      stroke(c, 2.6, alpha);
    });

    for (const r of rockets) {
      if (!r.on || r.t < 0) continue;
      const at = t => {
        const u = Math.max(0, t / r.time), rise = u * (2 - u);
        return [r.x0 + (r.x1 - r.x0) * u, r.y0 + (r.y1 - r.y0) * rise];
      };
      for (let j = 0; j < 3; j++) {
        ctx.beginPath();
        ctx.moveTo(...at(r.t - j * .07)); ctx.lineTo(...at(r.t - (j + 1) * .07));
        stroke(COLOURS[GOLD], 2.4 - j * .6, .9 - j * .3);
      }
    }
    ctx.globalAlpha = 1;
  };

  // reduced motion: three bursts, simulated off screen and painted once; the seed keeps it stable across resizes
  const still = () => {
    let s = seed * 7919;
    rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
    life.fill(0); spare = MAX;
    free.forEach((_, i) => free[i] = i);
    [[.18, .28], [.83, .22], [.73, .52]].forEach(([fx, fy], i) =>
      burst((seed + 2 + i) % 4, w * (fx + rand(-.05, .05)), h * (fy + rand(-.04, .04))));
    step.fill(.07); // longer streaks, so a frozen burst still reads as motion
    for (let i = 0; i < 40; i++) advance(1 / 60);
    dirty = true;
    draw();
  };

  const size = () => {
    const cw = host.clientWidth, ch = host.clientHeight;
    if (cw === w && ch === h) return;
    const scale = Math.min(devicePixelRatio || 1, 1.5);
    w = cw; h = ch;
    canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    if (STILL) still();
  };

  const stop = () => {
    if (done) return;
    done = true;
    cancelAnimationFrame(raf);
    watcher.disconnect();
    card.remove(); canvas.remove();
    onClose?.();
  };
  const close = () => {
    if (done || closing) return;
    closing = true;
    card.remove();
    for (const r of rockets) if (r.t < 0) r.on = false;
    if (STILL || !busy()) stop();
  };

  const frame = now => {
    raf = requestAnimationFrame(frame);
    if (document.hidden) { last = null; return; }
    const dt = last === null ? 0 : Math.max(0, Math.min(.05, (now - last) / 1000));
    last = now;
    clock += dt;
    if (!closing && clock >= due) {
      launch();
      due = clock + (clock < 25 ? rand(.55, 1.1) : rand(5, 9));
    }
    advance(dt);
    draw();
    if (closing && !busy()) stop();
  };

  explore.addEventListener('click', () => { close(); onExplore?.(); });
  more.addEventListener('click', () => {
    if (done || closing) return;
    if (STILL) { seed++; still(); } else volley(10, .11);
  });

  host.append(canvas, card);
  if (note && note.scrollHeight > note.clientHeight) note.tabIndex = 0;
  const watcher = new ResizeObserver(size);
  size();
  watcher.observe(host);
  if (!STILL) { volley(6, .22); raf = requestAnimationFrame(frame); }

  return { stop };
};
