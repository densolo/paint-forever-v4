set shell := ["bash", "-uc"]

# Build the paint-wasm crate and drop the JS/wasm output into paint-web's src.
build-wasm:
    wasm-pack build modules/paint-wasm --target web --out-dir ../paint-web/src/wasm

# Rebuild paint-wasm on change and run the Vite dev server concurrently.
# `set -m` gives each its own process group, so stopping ends exactly those two
# and what they started. Not `kill 0`: IntelliJ runs recipes in its own group,
# and stopping one took the IDE down with it.
dev: build-wasm
    #!/usr/bin/env bash
    set -euo pipefail
    set -m
    pids=()
    trap 'for p in "${pids[@]}"; do kill -- "-$p" 2>/dev/null || true; done' EXIT
    (cd modules/paint-wasm && cargo watch -w src -s "wasm-pack build --dev --target web --out-dir ../paint-web/src/wasm .") < /dev/null &
    pids+=($!)
    (cd modules/paint-web && pnpm dev) < /dev/null &
    pids+=($!)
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

# The macOS app (modules/paint-mac-desktop): build the web app, then the app,
# signed ad hoc for this Mac (no Apple account needed).
MAC_XCODEBUILD := "xcodebuild -project modules/paint-mac-desktop/PaintForever.xcodeproj -scheme PaintForever -derivedDataPath modules/paint-mac-desktop/build/DerivedData CODE_SIGN_IDENTITY=- CODE_SIGN_STYLE=Manual DEVELOPMENT_TEAM="

# Build the macOS app (Debug, ad hoc signed).
build-mac: build-web
    {{MAC_XCODEBUILD}} -configuration Debug build

# Unit, web-view integration and UI tests of the macOS app.
test-mac: build-web
    {{MAC_XCODEBUILD}} test

# The opt-in AppStoreScreenshots test draws them in a window and saves them
# in the sandboxed app's temporary folder, which this copies from.
# App Store screenshots (2880 x 1800) of the real Mac app into _docs/app-store/.
app-store-screenshots: build-web
    #!/usr/bin/env bash
    set -euo pipefail
    log=$(mktemp)
    TEST_RUNNER_PF_APP_STORE_SCREENSHOTS=1 {{MAC_XCODEBUILD}} -only-testing:PaintForeverTests/AppStoreScreenshots test > "$log" 2>&1 || { tail -40 "$log"; exit 1; }
    grep "SCREENSHOT " "$log" | sort -u || true
    dir=$(grep -o "SCREENSHOTS_DIR=.*" "$log" | head -1 | cut -d= -f2-)
    mkdir -p _docs/app-store
    cp "$dir"/*.png _docs/app-store/
    ls -l _docs/app-store

# Build and open the macOS app.
run-mac: build-mac
    open "modules/paint-mac-desktop/build/DerivedData/Build/Products/Debug/Paint Forever.app"

# Archive the Mac app in Release, signed for the App Store (Xcode's account,
# automatic signing): the version from tauri.conf.json (as the web app's
# About), a build number from the time.
archive-mac: build-web
    xcodebuild archive -project modules/paint-mac-desktop/PaintForever.xcodeproj -scheme PaintForever \
        -configuration Release -archivePath modules/paint-mac-desktop/build/PaintForever.xcarchive \
        -allowProvisioningUpdates CURRENT_PROJECT_VERSION=$(date -u +%Y%m%d%H%M) \
        MARKETING_VERSION=$(node -p "require('./modules/paint-desktop/tauri.conf.json').version")

# Upload the archive to App Store Connect (then TestFlight).
upload-mac: archive-mac
    xcodebuild -exportArchive -archivePath modules/paint-mac-desktop/build/PaintForever.xcarchive \
        -exportOptionsPlist modules/paint-mac-desktop/ExportOptions.plist \
        -exportPath modules/paint-mac-desktop/build/export -allowProvisioningUpdates

# The same tests against the live site.
test-e2e-live:
    cd modules/paint-e2e && E2E_BASE_URL=https://paint-forever.dc8.app pnpm test
