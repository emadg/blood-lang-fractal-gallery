# blood-lang-fractal-gallery

The first exhibit is a deep-zoom Mandelbrot set for the browser, down to about 10^301
magnification. `dist/index.html` is the whole app in one file; open it in any browser with WebGL 2.

Open `dist/index.html#snowman` for the Snowman theme: the set turned 90° clockwise, dressed as a
snowman, with falling snow.

"Send card" makes a link that opens at the same place, turned the same way, with a New Year
greeting, the sender's message and fireworks. The link holds everything after the `#`, so there is no
server. The message is compressed and scrambled, not encrypted. A word filter (`src/words.js`)
blocks rude messages when a link is made and hides them when one is opened. Messages are only ever shown as plain
text, and the page's security policy lets no script but its own run. `node --test tools/check-links.mjs`
tests the link format.

The site at https://snowman.emadgohari.com opens in the Snowman theme. To update it, run the
"Publish site" workflow on GitHub (`gh workflow run publish.yml`). Pushing alone does not publish.

The page counts the different snowmen you find, on your own device only. A snowman is a true small copy
of the whole set, with a heart-shaped body, a head and two hands; round bulbs do not count.
When Dive takes too long to find one, it asks for help: click a shape and the page checks that one only.

The camera button makes a picture of the snowman on screen with your count, to save, copy or share. It is
drawn on your device and never uploaded. In the other colours, the share icons are about exploring the set
instead of the snowman count.

- `engine/`: Blood code that computes one high-precision orbit per view, compiled to `engine.wasm`.
  It also supports four other fractal families that the page does not use yet.
- `src/`: the page, the WebGL shaders and the app script.
- `tools/`: `check-engine.mjs` compares the engine with BigInt; `find-landmarks.mjs` computes the
  coordinates in `landmarks.json`.

Rebuild the page with Node:

```bash
node build.mjs      # writes dist/index.html
```

`engine.wasm` is included, so you only need [Blood](https://github.com/anomalyco/blood) (built with
0.0.28) and Clang to change the engine. `build-engine.sh` expects a sandboxed Blood launcher at
`~/.local/share/blood-sandbox`. With Blood installed normally, run this in `engine/`:

```bash
blood test && blood build fractal.root --target wasm32-unknown-unknown --emit cdylib -o ../engine.wasm
```
