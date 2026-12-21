import SwiftUI

/// Paint Forever for macOS: a native window around the web app
/// (`modules/paint-web`, React UI + Rust/WASM core), bundled in
/// `Resources/web` and served by `AppSchemeHandler`.
@main
struct PaintForeverApp: App {
    @State private var bridge = DesktopBridge()

    var body: some Scene {
        // One window: the web app keeps one picture per browser tab, and the
        // window is that tab.
        Window("Paint Forever", id: "main") {
            PaintWebView(bridge: bridge)
                .frame(minWidth: 800, minHeight: 560)
        }
        .defaultSize(width: 1280, height: 860)
        .commands { AppCommands(bridge: bridge) }
    }
}
