import AppKit

/// Asks before a window with unsaved drawing closes, as Preview does: Save,
/// Delete (Discard Changes for a picture that has a file) or Cancel. A picture
/// the user saved or deleted this way is gone from the app's storage, so
/// Restore Closed Picture doesn't list it.
///
/// Quitting doesn't ask: the windows come back with their pictures.
///
/// SwiftUI has no hook for this and is the window's delegate itself, so this
/// takes the delegate's place and passes everything else on to it.
final class CloseGuard: NSObject, NSWindowDelegate {
    private let bridge: DesktopBridge
    /// Set once, and only used by AppKit on the main thread.
    private nonisolated(unsafe) weak var original: (any NSWindowDelegate)?
    private var asking = false

    init(window: NSWindow, bridge: DesktopBridge) {
        self.bridge = bridge
        original = window.delegate
        super.init()
        window.delegate = self
    }

    nonisolated override func responds(to selector: Selector!) -> Bool {
        super.responds(to: selector) || original?.responds(to: selector) == true
    }

    nonisolated override func forwardingTarget(for selector: Selector!) -> Any? { original }

    func windowShouldClose(_ window: NSWindow) -> Bool {
        // Nothing drawn yet, or no page to ask.
        guard bridge.isReady else { return true }
        guard !asking else { return false }
        asking = true
        Task {
            if await mayClose(window) { window.close() }
            asking = false
        }
        return false
    }

    private func mayClose(_ window: NSWindow) async -> Bool {
        // A page that doesn't answer closes without deleting: Restore has the picture.
        guard case let .closing(unsaved, file)? = await bridge.run("closing") else { return true }
        if unsaved {
            switch await Self.alert(file: file).beginSheetModal(for: window) {
            case .alertFirstButtonReturn: guard await bridge.save(asNew: false) else { return false }
            case .alertSecondButtonReturn: break
            default: return false
            }
        }
        await bridge.run("deletePicture")
        return true
    }

    private static func alert(file: String?) -> NSAlert {
        let alert = NSAlert()
        if let file {
            alert.messageText = "Do you want to save the changes to “\(file)”?"
            alert.informativeText = "Your changes will be lost if you don't save them."
        } else {
            alert.messageText = "Do you want to save this picture?"
            alert.informativeText = "A deleted picture can't be restored."
        }
        alert.addButton(withTitle: file == nil ? "Save…" : "Save")
        let delete = alert.addButton(withTitle: file == nil ? "Delete" : "Discard Changes")
        delete.hasDestructiveAction = true
        delete.keyEquivalent = "\u{8}" // ⌘⌫, as in other Mac apps
        delete.keyEquivalentModifierMask = .command
        alert.addButton(withTitle: "Cancel").keyEquivalent = "\u{1B}"
        return alert
    }
}
