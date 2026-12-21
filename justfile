set shell := ["bash", "-uc"]

# Build the paint-wasm crate and drop the JS/wasm output into paint-web's src.
build-wasm:
    wasm-pack build modules/paint-wasm --target web --out-dir ../paint-web/src/wasm

# Rebuild paint-wasm on change and run the Vite dev server concurrently.
# Two terminals is the more robust option; this backgrounds the watcher and
# brings it to the foreground on Ctrl-C so a single `just dev` still works.
dev: build-wasm
    #!/usr/bin/env bash
    set -euo pipefail
    trap 'kill 0' EXIT
    (cd modules/paint-wasm && cargo watch -w src -s "wasm-pack build --dev --target web --out-dir ../paint-web/src/wasm .") &
    (cd modules/paint-web && pnpm dev) &
    wait

# Production web build (wasm-opt'd wasm + Vite build).
build-web: build-wasm
    cd modules/paint-web && pnpm build

# Release desktop bundle, using paint-web's built dist/.
build-desktop: build-web
    cd modules/paint-desktop && cargo tauri build

# Desktop dev shell, loading paint-web's Vite dev server URL.
dev-desktop:
    cd modules/paint-desktop && cargo tauri dev

# Run tests for both the wasm crate and the web frontend (stubs for now).
# The web tests run the engine on the real WASM module, so build it first.
test: build-wasm
    cargo test -p paint-wasm
    cd modules/paint-web && pnpm test

# Playwright end-to-end tests (modules/paint-e2e) on a Vite dev server of their own.
test-e2e: build-wasm
    cd modules/paint-e2e && pnpm test

# The same tests against the live site.
test-e2e-live:
    cd modules/paint-e2e && E2E_BASE_URL=https://paint-forever.dc8.app pnpm test
