import Foundation

/// The pictures the app's windows show, kept across launches.
///
/// Each window shows one picture, named by an id the page uses as its tab id
/// (`paint-web` `tabIdentity.ts`), so the picture itself lives in the web
/// view's IndexedDB. macOS reopens windows with their ids by itself, unless
/// "Close windows when quitting an application" is on (the default); this
/// list covers that case: a window opened without an id takes the pictures
/// no window shows yet.
///
/// Closing a window by hand removes its picture from the list; quitting the
/// app keeps them all.
final class WindowRegistry {
    static let shared = WindowRegistry()

    private let defaults: UserDefaults
    private let key = "openPictures"
    /// Pictures shown by a window in this run of the app.
    private(set) var shown: Set<String> = []
    /// Set while the app quits: windows closing then keep their pictures.
    var isTerminating = false

    init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
    }

    /// Every picture to keep: shown now, or waiting for its window.
    var pictures: [String] { defaults.stringArray(forKey: key) ?? [] }

    /// For a window opened without a picture (the launch window, or File >
    /// New Window's default): the first picture no window shows, and the rest
    /// for windows of their own; a new picture if every one is shown.
    func claim() -> (picture: String, others: [String]) {
        let free = pictures.filter { !shown.contains($0) }
        guard let first = free.first else { return (UUID().uuidString, []) }
        return (first, Array(free.dropFirst()))
    }

    /// A window shows `picture`.
    func show(_ picture: String) {
        shown.insert(picture)
        if !pictures.contains(picture) { defaults.set(pictures + [picture], forKey: key) }
    }

    /// `picture`'s window closed: forgotten if the user closed it, kept if
    /// the app is quitting.
    func closed(_ picture: String) {
        shown.remove(picture)
        if !isTerminating { defaults.set(pictures.filter { $0 != picture }, forKey: key) }
    }
}
