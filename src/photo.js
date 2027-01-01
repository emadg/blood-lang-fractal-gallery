/* ---------- Picture to share ---------- */
// An instant photo of the snowman on screen with the count under it, in the 4:5 shape that Instagram shows whole.
// Everything is drawn on this device: the picture only leaves it if the person shares it.
const PHOTO = { w: 1080, h: 1350, edge: 48, top: 48, tall: 960 };
// With n = 0 it is a plain picture of the set, without the scarf and the snowmen.
// source: the canvas to copy from. at: { x, y, unit } is the snowman's middle and the size of its body, in canvas pixels.
const drawPhoto = async (source, at, n) => {
  const { w, h, edge, top, tall } = PHOTO, wide = w - 2 * edge, c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d');
  // Copy the picture before waiting for anything: the graphics card only keeps it until the next frame.
  const most = Math.min(source.width / wide, source.height / tall), k = Math.max(most * .4, Math.min(most, at.unit * 4.2 / tall)), sw = wide * k, sh = tall * k;
  const sx = Math.max(0, Math.min(source.width - sw, at.x - sw / 2)), sy = Math.max(0, Math.min(source.height - sh, at.y - (n ? at.unit * .35 : 0) - sh / 2));
  g.fillStyle = '#fbfdff'; g.fillRect(0, 0, w, h); g.imageSmoothingQuality = 'high'; g.drawImage(source, sx, sy, sw, sh, edge, top, wide, tall);
  // A scarf across the foot of the photo.
  const y = top + tall; if (n) { g.save(); g.beginPath(); g.rect(edge, y, wide, 26); g.clip(); g.fillStyle = '#f3e9d2'; g.fillRect(edge, y, wide, 26); g.fillStyle = '#c8202f';
  for (let x = edge - 40; x < w; x += 56) { g.beginPath(); g.moveTo(x, y + 26); g.lineTo(x + 28, y + 26); g.lineTo(x + 48, y); g.lineTo(x + 20, y); g.fill(); } g.restore(); }
  const title = !n ? 'Look what I found!' : n === 1 ? 'I found a snowman!' : `I found ${n.toLocaleString('en')} snowmen!`, script = '"Oleo Script", cursive', plain = '"Familjen Grotesk", system-ui, sans-serif';
  await Promise.race([Promise.all([document.fonts.load(`90px ${script}`, title), document.fonts.load(`600 36px ${plain}`)]), new Promise(done => setTimeout(done, 2500))]).catch(() => { });
  g.textAlign = 'center'; g.fillStyle = '#12304d'; g.font = `96px ${script}`; g.fillText(title, w / 2, 1150, wide);
  g.font = `500 38px ${plain}`; g.fillText(n ? 'hiding in the Mandelbrot set. How many can you find?' : 'deep in the Mandelbrot set. How far can you go?', w / 2, 1220, wide);
  g.font = `700 38px ${plain}`; g.fillStyle = '#b3172a'; g.fillText('snowman.emadgohari.com', w / 2, 1290, wide);
  return c;
};
const openPhoto = async (picture, n) => {
  if (document.querySelector('dialog.share')) return;
  const dialog = document.createElement('dialog'); dialog.className = 'share photo'; dialog.setAttribute('aria-labelledby', 'photo-title');
  dialog.innerHTML = `
    <div class="share-head"><h2 id="photo-title">${n ? 'Share your snowman' : 'Share your picture'}</h2><button type="button" class="share-close" aria-label="Close">×</button></div>
    <div class="photo-view"></div>
    <div class="share-actions">
      <button type="button" class="share-copy photo-send" hidden>Share picture</button>
      <button type="button" class="photo-save">Save picture</button>
      <button type="button" class="photo-copy" hidden>Copy picture</button>
    </div>
    <p class="share-quiet">Add it to a post on Instagram, X, Facebook or anywhere else.</p>
    <p class="share-status" role="status"></p>`;
  const find = q => dialog.querySelector(q), status = find('.share-status');
  const guard = e => e.stopPropagation(); addEventListener('keydown', guard, true);
  dialog.addEventListener('close', () => { removeEventListener('keydown', guard, true); dialog.remove(); });
  find('.share-close').onclick = () => dialog.close(); for (const b of dialog.querySelectorAll('.share-actions button')) b.disabled = true;
  document.body.append(dialog); dialog.showModal();
  const c = await picture; c.setAttribute('role', 'img'); c.setAttribute('aria-label', n ? `An instant photo of the snowman, with the words: I found ${n === 1 ? 'a snowman' : n + ' snowmen'}` : 'An instant photo of this part of the Mandelbrot set, with the words: Look what I found!'); find('.photo-view').append(c);
  const blob = await new Promise(done => c.toBlob(done, 'image/png')); if (!blob) { status.textContent = 'The picture could not be made. Close this and try again.'; return; }
  const name = n ? `snowmen-found-${n}.png` : 'mandelbrot-set.png', file = new File([blob], name, { type: 'image/png' });
  find('.photo-send').hidden = !(navigator.canShare && navigator.canShare({ files: [file] })); find('.photo-copy').hidden = !(window.ClipboardItem && navigator.clipboard && navigator.clipboard.write);
  for (const b of dialog.querySelectorAll('.share-actions button')) b.disabled = false;
  find('.photo-send').onclick = async () => { try { await navigator.share({ files: [file] }); } catch (e) { if (e.name !== 'AbortError') status.textContent = 'Sharing did not work here. Save the picture instead.'; } };
  find('.photo-save').onclick = () => { const url = URL.createObjectURL(blob), a = Object.assign(document.createElement('a'), { href: url, download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(url), 10000); status.textContent = 'Picture saved to your downloads.'; };
  find('.photo-copy').onclick = async () => { try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); status.textContent = 'Picture copied. Paste it into your post.'; } catch { status.textContent = 'Copying did not work here. Save the picture instead.'; } };
};
