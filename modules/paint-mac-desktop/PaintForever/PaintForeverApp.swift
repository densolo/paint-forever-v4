import AppKit
import SwiftUI

/// Paint Forever for macOS: native windows around the web app
/// (`modules/paint-web`, React UI + Rust/WASM core), bundled in
/// `Resources/web` and served by `AppSchemeHandler`.
@main
struct PaintForeverApp: App {
    static let windowId = "main"
    @NSApplicationDelegateAdaptor private var delegate: AppDelegate

    var body: some Scene {
        // Several windows, one picture each; the value is the picture's id,
        // stored with the window so macOS reopens it with its picture.
        WindowGroup("Paint Forever", id: Self.windowId, for: String.self) { $pictureId in
            PaintWindow(pictureId: $pictureId)
        }
        // Files from the Dock go to AppDelegate; SwiftUI would add a blank window for each.
        .handlesExternalEvents(matching: [])
        .defaultSize(width: 1280, height: 860)
        .commands { AppCommands() }
    }
}

final class AppDelegate: NSObject, NSApplicationDelegate {
    /// A file chosen in the Dock's menu.
    func application(_ application: NSApplication, open urls: [URL]) {
        OpenFiles.shared.open(urls)
    }

    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        // Windows closing now keep their pictures for the next launch.
        WindowRegistry.shared.isTerminating = true
        return .terminateNow
    }
}
