#!/bin/bash
# Test the Blood engine and compile it to engine.wasm, inside the Blood sandbox.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); box=$HOME/.local/share/blood-sandbox
mkdir -p "$box/work/fractal"
cp "$here"/engine/*.blood "$box/work/fractal/"
cd "$box/work/fractal"
"$box/blood-sandbox" check && "$box/blood-sandbox" test && "$box/blood-sandbox" lint
"$box/blood-sandbox" build fractal.root --target wasm32-unknown-unknown --emit cdylib -o /work/fractal/engine.wasm
cp engine.wasm "$here/engine.wasm"
