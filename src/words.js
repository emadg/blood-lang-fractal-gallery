/* ---------- Message filter ---------- */
// Keeps rude and hateful messages out of share links, and out of greetings opened from hand-made links.
// The lists are in ROT13 so that the source is not a page of slurs. No list catches everything.
const rot13 = s => s.replace(/[a-z]/g, c => String.fromCharCode((c.charCodeAt(0) - 84) % 26 + 97));
const RUDE = {
  anywhere: rot13('shpx fuvg phag avttre avttn snttbg zbgureshpx nffubyr nefrubyr ovgpu juber jnax pbpxfhpx qvpxurnq oybjwbo unaqwbo wvmm obyybpx onfgneq fyhg gjng chffl ergneq genaal xvxr cnrqbcuvyr crqbcuvyr nefpuybpu sbgmr uherafbua jvpufre fpurvffr chgnva pbaaneq fnybcr raphyr craqrwb uvwbchgn zvreqn pnoeba').split(' '),       // also inside longer words
  whole: rot13('nff nefr nffrf qhzonff wnpxnff snt sntf pbpx pbpxf cevpx cevpxf gvg gvgf gvggvrf phz phzzvat cravf intvan qvyqb cbea cbeab encr encrq encvfg anmv fcvp fcvpf puvax puvaxf tbbx tbbxf cnxv cnxvf pbba pbbaf qlxr qlxrf xlf shx shxvat spx spxvat shpxva cuhpx fug ogpu ovngpu chgn chgb chgnf zreqr svpxra urvy uvgyre zvys ubr ubrf fgsh tgsb').split(' '),
  phrases: rot13('xvyy lbhefrys|xvyy lbhe frys|tb qvr|ubcr lbh qvr|fhpx zl|fvrt urvy|juvgr cbjre|oybj wbo|unaq wbo').split('|'),
  safe: rot13('fphagubecr fuvgnxr fuvvgnxr avtre avtrevn avtrevna avtrevra fjnax fjnaxl fjnaxrq fjnaxvat ergneqnag ergneqnagf vfuvgn nxfuvgn enxfuvgn unefuvgn avfuvgn xfuvgvw gnxrfuvgn zngfhfuvgn lnznfuvgn xvabfuvgn zbevfuvgn unfuvgn').split(' '),       // innocent words that contain a rude one
};
const LOOKS_LIKE = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's', '!': 'i', '|': 'i', а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', у: 'y', х: 'x', і: 'i', ѕ: 's', к: 'k', т: 't', н: 'h', м: 'm', α: 'a', ο: 'o', ρ: 'p', υ: 'u', ι: 'i', κ: 'k', τ: 't', ß: 'ss' };
const rude = message => {
  const once = s => s.replace(/(.)\1+/g, '$1'), few = s => s.replace(/(.)\1\1+/g, '$1$1');
  const plain = String(message ?? '').normalize('NFKD').toLowerCase().replace(/[\p{M}\p{Cf}]/gu, '');
  // Numbers and signs count as letters only inside something that has letters, and ! not at the end.
  const words = plain.split(/[\s,;:?"“”()[\]{}<>/\\]+/).map(w => w.replace(/[!|.]+$/, '')).filter(w => /\p{L}/u.test(w)).map(w => [...w].map(c => LOOKS_LIKE[c] ?? c).join(''));
  const parts = words.flatMap(w => [...w.split(/[^a-z*]+/), ...(/^[a-z*]([^a-z*]+[a-z*])+$/.test(w) ? [w.replace(/[^a-z*]/g, '')] : [])]).filter(Boolean);
  for (const run of words.join(' ').match(/(?<![a-z*])[a-z*](?:[^a-z*]+[a-z*](?![a-z*])){2,}/g) ?? []) parts.push(run.replace(/[^a-z*]/g, ''));
  const hit = w => {
    if (RUDE.safe.some(s => w === s || w === s + 's')) return false;
    if (/[a-z]/.test(w) && /[a-z]\*+[a-z]/.test(w)) { const like = new RegExp('^' + w.replace(/\*+/g, m => `[a-z]{1,${m.length}}`)); if ([...RUDE.anywhere, ...RUDE.whole].some(r => like.test(r) && r.length <= w.length + 1)) return true; }
    w = w.replace(/\*/g, '');
    return RUDE.anywhere.some(r => w.includes(r) || once(w).includes(once(r))) || [w, few(w), w.replace(/(.)\1\1+/g, '$1')].some(v => RUDE.whole.includes(v));
  };
  const line = ` ${parts.join(' ')} `;
  return parts.some(hit) || RUDE.phrases.some(p => line.includes(` ${p} `));
};
