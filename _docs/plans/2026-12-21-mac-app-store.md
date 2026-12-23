# Mac App Store app: native Xcode shell

## Prompt
Prepare Paint Forever for the Mac App Store as a native macOS app: a small
Swift/AppKit shell that hosts the built web app (`modules/paint-web/dist`:
React UI + Rust/WASM core) in a `WKWebView`, instead of the Tauri bundle
(`modules/paint-desktop`), whose App Store signing has to be assembled by hand
outside Xcode. The shell lives in its own module, `modules/paint-mac-desktop`,
with its unit and UI tests. It ships under the bundle ID of the Swift app it
replaces, `app.dc8.paintforever`, which was never released. An iPhone/iPad app
may follow later as a separate module.

## Facts from the Swift app (`~/dc8/PaintForever/PaintForever`)
- Bundle ID `app.dc8.paintforever`; team `JTK78BBZ2Y`; automatic signing.
- macOS 14.0 minimum; `SDKROOT = macosx`; Swift 5; generated Info.plist
  (`GENERATE_INFOPLIST_FILE`), category `public.app-category.graphics-design`.
- Entitlements: App Sandbox + user-selected files read/write.
- One `PaintForever.xcodeproj` with three targets in sibling folders, using
  Xcode's synchronized folders (no file lists in the project):
  `PaintForever` (app), `PaintForeverTests` (unit tests, hosted in the app),
  `PaintForeverUITests` (UI tests); one shared scheme.
- Never released: v4 takes over the bundle ID (and the App Store Connect
  record, if one exists) as its first release. The old app and this one can't
  be installed side by side; the Tauri build keeps `app.dc8.paintforever.v4`.

## Layout
The standard Xcode layout, as in the Swift app: one project, three targets.

```
modules/paint-mac-desktop/
  PaintForever.xcodeproj      one project, shared scheme "PaintForever"
  PaintForever/               the app (shell)
    PaintForeverApp.swift     SwiftUI App / AppDelegate, window, menus
    WebView.swift             WKWebView setup, navigation, UI delegate
    AppSchemeHandler.swift    serves the bundled web app at app://paint/
    Bridge.swift              JS <-> Swift messages (files, clipboard, menus)
    Info / Assets / entitlements / PrivacyInfo.xcprivacy
  PaintForeverTests/          unit tests (Swift Testing): scheme handler
                              (paths, MIME types, 404s), bridge messages
  PaintForeverUITests/        UI tests (XCUITest): launch, the web app and
                              WASM load, draw through menus, open/save
```

- The web build is not copied into the repo: a build phase runs
  `just build-web` output's `dist/` into the bundle's `Resources/web/` (CI
  builds `dist/` first).
- Code shared with a future iOS module would move into a Swift package then;
  not now.
- Module name for later mobile: `modules/paint-ios` (Apple's name for the
  platform; iPadOS builds from the same target).

## Approach
- `WKWebView` loads `app://paint/index.html`. A `WKURLSchemeHandler` serves
  files from `Resources/web/` with correct MIME types (`application/wasm` for
  the core: WebAssembly can't load from `file://`).
- The web app learns it runs in the shell (a `?shell=mac` query or an injected
  user script), so it: hides web-only chrome (Help link goes native), sends
  file and clipboard actions to Swift through `window.webkit.messageHandlers`,
  and never sends error reports (`REPORTING_HOST` already excludes it).
- Native menus (File, Edit, Image, View, Help) call the engine through a small
  JS entry point (the same actions as the ribbon), so shortcuts work the macOS
  way.
- Documents: open and save PNG/JPEG through `NSOpenPanel` / `NSSavePanel`
  (sandbox: user-selected files). Later: a document-based app (recent files,
  Open With).
- Reopen the last picture on launch: today reload recovery keys off
  `sessionStorage`, which an app loses on quit; the shell needs a stable tab
  identity (to be designed in the web layer).
- Privacy manifest, app icon (from the Swift app's AppIcon set), version from
  `modules/paint-desktop/tauri.conf.json` until Tauri goes.

## Steps
1. **Spike** (throwaway-quality, then kept if it works): the project with the
   three targets; the scheme handler; load `dist/`. Check in the app:
   WASM loads, drawing works, IndexedDB and Web Locks under `app://`,
   reload recovery, image paste/copy, speed on a large canvas.
2. **Signing proof:** archive, upload to App Store Connect, install from
   TestFlight. Before any more features.
3. Bridge: open/save, clipboard, native menus and shortcuts.
4. Launch restore; About / Help natively; privacy manifest; icon.
5. Tests: unit tests for the scheme handler and bridge; UI tests for launch
   and a draw; `just` recipes; CI (macOS runner, build and test, unsigned).
6. App Store listing: screenshots (from the Playwright gallery tests or the
   README script), description, privacy answers ("Data Not Collected"),
   support URL (the help page), privacy policy URL.

## Spike findings (2026-12-21)
- Works under `app://paint` in the sandboxed app: the page loads, the WASM
  core draws, `isSecureContext` is true, IndexedDB, sessionStorage and Web
  Locks work, `/version.json` is served (unit tests in `WebAppLoadTests`).
- A sandboxed app's WKWebView needs `com.apple.security.network.client`
  (Outgoing Connections): without it WebKit's networking process dies and the
  page never loads, even though everything is local. Expected for App Review.
- Accessibility: the ribbon's tool buttons (`aria-pressed`) are checkboxes to
  macOS, so UI tests query `webView.checkBoxes["Pencil"]`.
- Error reporting stays off by itself: the origin is `app://paint`, not
  `REPORTING_HOST`.
- Project file written by hand (synchronized folders, objectVersion 77);
  `xcodebuild -list`, build and test accept it.

## Bridge and menus (step 3, 2026-12-21)
- Naming: the web side calls the native app "desktop" (`platform/desktopPlatform.ts`,
  `window.paintDesktop`, `DesktopBridge`), not "shell", which reads as a terminal.
- Error monitoring: Apple's built-in crash reports only (decided); the page's
  JavaScript errors go to the system log through the bridge.
- The page detects the desktop app through `window.paintDesktop` (injected at
  document start) and hides the File menu and the Help link; the menu bar has
  File (New, Open, Save, Save As… with a Format menu: see [the File menu plan](2026-12-23-file-menu.md)), Edit (Undo, Redo, Cut, Copy, Paste, Delete,
  Select All), Image (Crop, Resize and Skew, rotate and flip), View (zoom,
  rulers, gridlines, status bar) and Help (help page, privacy policy, on the
  site). About is the standard macOS panel.
- Clipboard through `NSPasteboard` (PNG + TIFF out; PNG, TIFF, PDF in), so no
  WebKit permission prompt.
- ⌘W closes the window in the app (the page's Ctrl/⌘W Resize shortcut is
  skipped there); shortcut labels in the page read ⌘ on Apple keyboards,
  in the browser too.
- Tests: web `platform/desktopPlatform.test.ts`, `shortcut.test.ts`; Mac `WebAppLoadTests` (desktop app detected, File
  menu hidden, state reaches the menus, copy/paste through a private
  pasteboard, commands); `LaunchTests` (File/Help hidden in the page, present
  in the menu bar); Playwright `menus.spec.ts` (present in the web version).

## Windows and launch restore (step 4, 2026-12-21)
Prompt: support several windows in the Mac app, one picture each, and bring
every picture back after quitting and relaunching.

- Today: one `Window`, one `DesktopBridge`; the page finds its picture by a
  tab id in `sessionStorage`, which a WKWebView loses on quit.
- Each window shows one picture, named by a picture id. The window is a
  `WindowGroup(for: String.self)` whose value is that id, so macOS's own
  window restoration reopens each window with its picture.
- macOS skips restoration when "Close windows when quitting an application"
  is on (the default). So the app also keeps its own list of open pictures
  (`WindowRegistry`, in `UserDefaults`): a window opened without an id (the
  launch window) takes the pictures nobody shows yet and opens a window for
  each; only when there are none does it start a new picture. Closing a
  window by hand removes its picture from the list (quitting doesn't).
- The page takes its id from `window.paintDesktop.windowId` instead of
  `sessionStorage` (`DesktopPlatform.resolveIdentity`), and housekeeping keeps every listed
  picture (`paintDesktop.keep`); pictures of closed windows go after 7 days,
  like closed browser tabs.
- One `DesktopBridge` per window; the menu bar talks to the focused window's
  (`focusedSceneValue`), so Undo, Redo and Crop follow the window in front.
- File: New Window (⌘N, the Mac's convention; the page's own ⌘N is skipped in
  the app), New Picture (clears this window, asks first), Open, Save.
- Window title: the page's `document.title` when it names a file
  ("x.png - Paint"), otherwise "Paint Forever".
- Tests: web `tabIdentity` with a desktop id; Mac `WindowRegistry` unit
  tests (claim, release, quit keeps); WebAppLoadTests (the page uses the
  window id, two web views keep separate pictures and get them back after
  being recreated); LaunchTests (⌘N opens a second window).

- The built app is `Paint Forever.app` (`PRODUCT_NAME`; the Swift module
  stays `PaintForever`), since the Dock and Finder show the file name, not
  `CFBundleDisplayName`, for an app that isn't localized.

- Web structure (2026-12-21): everything that differs between a browser tab
  and the app goes through a `Platform` interface in `paint-web/src/platform/`
  (`platform.ts`, `browserPlatform.ts`, `desktopPlatform.ts`, `index.ts` choosing one),
  instead of `window.paintDesktop` checks in each component. (First named
  `host`, renamed because "host" reads as a server.)

## Loading screen (2026-12-21)
- Measured in the app: a cold start takes ~2 s (WebKit's processes ~0.8 s,
  first parse and compile of the scripts ~1 s, engine and picture ~0.2 s); a
  warm one ~0.25 s. The window was white all along, and the page rendered
  nothing until the engine existed.
- The app covers the web view with the icon and a spinner (`LoadingView`)
  until the page's first state message; the website shows the same kind of
  placeholder from `index.html` until the editor renders.

## Signing check and TestFlight (step 2, 2026-12-21)
- Xcode's account signs automatically; the first archive created the Apple
  Distribution certificate and the Mac App Store profile.
- Added for the upload: `PrivacyInfo.xcprivacy` (UserDefaults, CA92.1),
  `ITSAppUsesNonExemptEncryption = NO`, build numbers from the time,
  `just archive-mac` / `upload-mac` with `ExportOptions.plist`.
- Version 4.0.0: App Store Connect already had 1.5.4 from the Swift app, and
  versions must go up; 4 also matches the project's "v4".

## Testing
- Unit (Swift Testing, in-process): scheme handler resolves paths and MIME
  types, rejects `..` and unknown files; bridge parses messages.
- UI (XCUITest): the app launches, the canvas appears, a menu command draws or
  changes state, open/save panels appear.
- The web app's own behavior stays covered by Rust, Vitest and Playwright.

## Open questions
- Does App Store Connect already have a record for `app.dc8.paintforever`
  (name "Paint Forever" reserved)?
- Creating the project: hand-written `project.pbxproj` with synchronized
  folders (no new tools), XcodeGen (`project.yml`, needs `brew install
  xcodegen`), or File > New in Xcode by the user.
- Keep Tauri for a notarized DMG / Windows, or remove it once this ships?
