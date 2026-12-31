// Join the page, shaders, script, landmarks and the Blood engine into one HTML file.
import { readFileSync as r, writeFileSync, mkdirSync } from 'node:fs';
const at = p => new URL(p, import.meta.url), t = p => r(at(p), 'utf8');
const all = JSON.parse(t('landmarks.json')), used = ['seahorse', 'star', 'elephant', 'seahorse-mini40', 'star-mini40', 'whirl-mini90', 'elephant-mini90'];
const js = [t('src/shaders.js'), `const LANDMARKS = ${JSON.stringify(Object.fromEntries(used.map(k => [k, all[k]])))};`, `// engine/root.blood compiled to WebAssembly\nconst ENGINE = '${r(at('engine.wasm')).toString('base64')}';`, t('src/words.js'), t('src/link.js'), t('src/share.js'), t('src/party.js'), t('src/app.js')].join('\n');
mkdirSync(at('dist'), { recursive: true });
writeFileSync(at('dist/index.html'), t('src/index.html').replace('/*STYLE*/', () => t('src/share.css') + t('src/party.css')).replace('/*SCRIPT*/', () => js));
