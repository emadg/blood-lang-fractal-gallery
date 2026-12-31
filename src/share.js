/* ---------- Share dialog ---------- */
// Copy what a text box holds; true if it worked. The second way is for browsers that refuse the first.
const copyFrom = async box => {
  try { await navigator.clipboard.writeText(box.value); return true; } catch { box.focus(); box.select(); try { return document.execCommand('copy'); } catch { return false; } }
};
const openShare = ({ getState, onOpen }) => {
  if (document.querySelector('dialog.share')) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'share';
  dialog.setAttribute('aria-labelledby', 'share-title');
  dialog.innerHTML = `
    <div class="share-head">
      <h2 id="share-title">Share this spot</h2>
      <button type="button" class="share-close" aria-label="Close">×</button>
    </div>
    <label for="share-message">Your message (optional)</label>
    <textarea id="share-message" rows="4" aria-describedby="share-count share-warn share-note"></textarea>
    <div class="share-emojis" role="group" aria-label="Add an emoji"></div>
    <p id="share-count" class="share-quiet"></p>
    <p class="share-warn" id="share-warn" role="alert"></p>
    <p id="share-note" class="share-quiet">Whoever opens the link sees a Happy New Year 2027 greeting with your message. The link scrambles the message but does not keep it secret.</p>
    <label class="share-check"><input type="checkbox" checked>Stand it upright</label>
    <label for="share-link">Link</label>
    <input type="text" id="share-link" readonly>
    <div class="share-actions">
      <button type="button" class="share-copy">Copy link</button>
      <button type="button" class="share-preview">Preview</button>
    </div>
    <p class="share-status" role="status"></p>
    <div class="share-treat" hidden><span class="share-cup" aria-hidden="true">☕</span><p>It’s cold out here… 🥺<br>Send the creator a <a href="https://buy.stripe.com/cNidR87o21iG4lm0yB4gg00" target="_blank" rel="noopener noreferrer" aria-label="hot chocolate (opens in a new tab)">hot chocolate</a> or two?</p></div>`;
  const find = q => dialog.querySelector(q);
  const text = find('textarea'), upright = find('[type=checkbox]'), link = find('#share-link'), status = find('.share-status');
  let state = getState({ upright: upright.checked });

  let hash = '', turn = 0;
  const update = async () => {
    const mine = ++turn;
    find('#share-count').textContent = `${200 - [...text.value].length} characters left`;
    status.textContent = '';
    const bad = rude(text.value), warn = 'This message has a word or phrase that can’t be shared. Change it to get your link.';
    if (find('.share-warn').textContent !== (bad ? warn : '')) find('.share-warn').textContent = bad ? warn : '';
    text.setAttribute('aria-invalid', bad);
    find('.share-copy').disabled = find('.share-preview').disabled = bad;
    if (bad) { hash = link.value = ''; return; }
    const made = await encodeShare({ state, message: text.value });
    if (mine === turn) { hash = made; link.value = location.href.split('#')[0] + hash; }
  };
  // Trims what was just typed or pasted (before the caret), not the end of the message.
  const limit = () => {
    const at = text.selectionStart, tail = text.value.slice(at);
    if ([...text.value].length <= 200) return;
    const head = [...text.value.slice(0, at)].slice(0, Math.max(0, 200 - [...tail].length)).join('');
    text.value = head + tail;
    text.setSelectionRange(head.length, head.length);
  };
  text.oninput = e => { if (!e.isComposing) limit(); update(); };
  text.addEventListener('compositionend', () => { limit(); update(); });
  for (const [emoji, name] of [['🎉', 'party popper'], ['🎆', 'fireworks'], ['✨', 'sparkles'], ['⛄', 'snowman'], ['❄️', 'snowflake'], ['🥂', 'clinking glasses'], ['🎁', 'gift'], ['❤️', 'heart']]) {
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: emoji });
    b.setAttribute('aria-label', 'Add ' + name);
    b.onclick = () => { text.setRangeText(emoji, text.selectionStart, text.selectionEnd, 'end'); limit(); update(); };
    find('.share-emojis').append(b);
  }
  upright.onchange = () => { state = getState({ upright: upright.checked }); update(); };

  find('.share-copy').onclick = async () => {
    status.textContent = '';
    status.textContent = await copyFrom(link) ? 'Link copied.' : 'Copy the selected link.';
    find('.share-treat').hidden = status.textContent !== 'Link copied.';
  };
  find('.share-preview').onclick = () => {
    const to = hash;
    dialog.close();
    dialog.remove();
    onOpen(to);
  };
  find('.share-close').onclick = () => dialog.close();

  // Capture on window, because focus can fall to body after a backdrop click. Typing and Escape still work.
  const guard = e => e.stopPropagation();
  addEventListener('keydown', guard, true);
  dialog.addEventListener('close', () => { removeEventListener('keydown', guard, true); dialog.remove(); });

  document.body.append(dialog);
  update();
  dialog.showModal();
  text.focus();
};
