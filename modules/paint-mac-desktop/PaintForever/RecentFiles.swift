import AppKit
import Observation

/// The files for File > Open Recent: opened or saved lately, the latest first.
///
/// macOS keeps the list (`NSDocumentController`, which works without document
/// classes): it follows moved files, lets the sandboxed app read them again
/// after a relaunch, obeys the system's setting for how many to show, and
/// shows them in the Dock menu too. Tests keep a list in memory, so theirs
/// never end up in the user's.
@Observable
final class RecentFiles {
    static let shared = RecentFiles(controller: TestMode.isOn ? nil : .shared)

    private(set) var urls: [URL]
    @ObservationIgnored private let controller: NSDocumentController?

    init(controller: NSDocumentController?) {
        self.controller = controller
        urls = controller?.recentDocumentURLs ?? []
    }

    func add(_ url: URL) {
        controller?.noteNewRecentDocumentURL(url)
        // The controller updates its own list a moment later.
        urls = [url] + urls.filter { $0 != url }
        let limit = controller?.maximumRecentDocumentCount ?? 10
        urls = Array(urls.prefix(limit))
    }

    func clear() {
        controller?.clearRecentDocuments(nil)
        urls = []
    }

    /// The menu's name for a file; with its folder if another has the same name.
    func title(of url: URL) -> String {
        let name = url.lastPathComponent
        guard urls.contains(where: { $0 != url && $0.lastPathComponent == name }) else { return name }
        return "\(name) — \(url.deletingLastPathComponent().lastPathComponent)"
    }
}
