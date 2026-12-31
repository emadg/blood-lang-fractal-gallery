// Join the page, shaders, script, landmarks and the Blood engine into one HTML file.
import { readFileSync as r, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
const at = p => new URL(p, import.meta.url), t = p => r(at(p), 'utf8');
const all = JSON.parse(t('landmarks.json')), used = ['seahorse', 'star', 'elephant', 'seahorse-mini40', 'star-mini40', 'whirl-mini90', 'elephant-mini90'];
const js = [t('src/shaders.js'), `const LANDMARKS = ${JSON.stringify(Object.fromEntries(used.map(k => [k, all[k]])))};`, `// engine/root.blood compiled to WebAssembly\nconst ENGINE = '${r(at('engine.wasm')).toString('base64')}';`, t('src/words.js'), t('src/link.js'), t('src/share.js'), t('src/photo.js'), t('src/music.js'), t('src/dive.js'), t('src/party.js'), t('src/app.js')].join('\n');
let page = t('src/index.html').replace('/*ICON*/', () => 'data:image/svg+xml,' + encodeURIComponent(t('src/icon.svg').trim())).replace('/*STYLE*/', () => t('src/share.css') + t('src/party.css')).replace('/*SCRIPT*/', () => js);
// Only this exact script may run, and the page may not send data anywhere. Shared messages are shown as
// plain text already; this is the second lock.
const own = page.slice(page.indexOf('<script>') + 8, page.lastIndexOf('</script>'));
const policy = ["default-src 'none'", `script-src 'sha256-${createHash('sha256').update(own).digest('base64')}' 'wasm-unsafe-eval'`, "style-src 'unsafe-inline' https://fonts.googleapis.com", 'font-src https://fonts.gstatic.com', 'img-src data:', "base-uri 'none'", "form-action 'none'"].join('; ');
page = page.replace('/*POLICY*/', () => policy);
mkdirSync(at('dist'), { recursive: true });
writeFileSync(at('dist/index.html'), page);
