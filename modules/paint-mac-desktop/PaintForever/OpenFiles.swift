import AppKit

/// Files opened without choosing a window for them: from the Dock's recent
/// files, or from File > Open Recent while no window is open. Each gets a
/// window of its own, or the one that already shows it comes to the front.
final class OpenFiles {
    static let shared = OpenFiles()

    /// Opens a window for a picture id: SwiftUI's action, which only a view
    /// can get. The first window sets it; until then files wait.
    var openWindow: ((String) -> Void)? {
        didSet { openWaiting() }
    }
    private var waiting: [URL] = []
    /// The file each new window opens once its page is ready.
    private var files: [String: URL] = [:]

    func open(_ urls: [URL]) {
        waiting += urls.filter { !Self.showWindow(of: $0) }
        openWaiting()
        // Started by a file, the app opens no window by itself.
        if openWindow == nil {
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { self.openLaunchWindow() }
        }
    }

    /// At launch: a file for the blank window that opens anyway.
    func assignWaiting(to picture: String) {
        if !waiting.isEmpty { files[picture] = waiting.removeFirst() }
    }

    /// The file this window should open, once.
    func take(for picture: String) -> URL? { files.removeValue(forKey: picture) }

    /// Brings the window showing `url` to the front, if there is one.
    static func showWindow(of url: URL) -> Bool {
        guard let window = NSApp.windows.first(where: {
            $0.isVisible && ($0.delegate as? CloseGuard)?.bridge.fileURL?.standardizedFileURL == url.standardizedFileURL
        }) else { return false }
        window.makeKeyAndOrderFront(nil)
        return true
    }

    /// Opens the window a normal launch starts with, through File > New
    /// Window (see AppCommands); it brings back the others and the files.
    private func openLaunchWindow() {
        guard openWindow == nil, let menu = NSApp.mainMenu?.items.first(where: { $0.submenu?.title == "File" })?.submenu else { return }
        menu.update()
        if let item = menu.items.firstIndex(where: { $0.title == "New Window" }) { menu.performActionForItem(at: item) }
    }

    private func openWaiting() {
        guard let openWindow else { return }
        while !waiting.isEmpty {
            let picture = UUID().uuidString
            files[picture] = waiting.removeFirst()
            openWindow(picture)
        }
    }
}
