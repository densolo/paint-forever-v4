import AppKit
import Testing
import WebKit
@testable import PaintForever

/// Closing real windows of the app the tests run in. (SwiftUI evaluates a
/// closed window's view again a moment later, which once put its picture back
/// on the list, so every window ever closed came back at the next launch.)
@MainActor
@Suite(.serialized)
struct WindowCloseTests {
    @Test func aWindowClosedByHandStaysClosedAtTheNextLaunch() async throws {
        let registry = WindowRegistry.shared
        try await until { registry.pictures.count == 1 }
        let first = registry.pictures

        let page = try #require(webViews().first)
        try await ready(page)
        let window = try #require(try await newWindow(besides: page).window)
        #expect(registry.pictures.count == 2)
        try await close(window) { !window.isVisible }
        #expect(registry.pictures == first)
        try await Task.sleep(for: .seconds(2)) // SwiftUI looks at the closed window again
        #expect(registry.pictures == first)
        #expect(registry.shown == Set(first))
    }

    /// File > Restore Closed Picture: a closed window lets go of its picture,
    /// so the page lists it, and choosing it opens a window with it again.
    @Test func aClosedWindowsPictureCanBeRestored() async throws {
        let registry = WindowRegistry.shared
        try await until { registry.pictures.count == 1 }
        let first = try #require(webViews().first)
        try await ready(first)

        let menu = try #require(NSApp.mainMenu?.items.first { $0.submenu?.title == "File" }?.submenu)
        menu.update()
        menu.performActionForItem(at: try #require(menu.items.firstIndex { $0.title == "New Window" }))
        try await until { webViews().count == 2 }
        let second = try #require(webViews().first { $0 !== first })
        let id = try #require(registry.pictures.last)
        try await ready(second)
        _ = try await second.evaluateJavaScript("window.paintForever.newImage(77, 55); window.paintForever.fill(5, 5, { color: '#ff0000' }); 1")
        try await Task.sleep(for: .seconds(2)) // the autosave
        second.window?.close() // without asking, as if the app had crashed

        // The page finds it: its window no longer holds the picture's lock.
        try await until(first, "!(await navigator.locks.query()).held.some((l) => l.name.endsWith('\(id)'))")
        _ = try await first.callAsyncJavaScript("await window.paintDesktopRun('restorePicture')", contentWorld: .page)
        try await until(first, "[...document.querySelectorAll('.closed-picture')].some((b) => b.textContent.includes('77 × 55'))")
        _ = try await first.evaluateJavaScript(
            "[...document.querySelectorAll('.closed-picture')].find((b) => b.textContent.includes('77 × 55')).click()"
        )
        try await until { registry.pictures.contains(id) && webViews().count == 2 }
        let restored = try #require(webViews().first { $0 !== first })
        try await ready(restored)
        try await until(restored, "window.paintForever.getState().width === 77 && window.paintForever.getPixel(5, 5)[1] === 0")
        restored.window?.close()
        try await until { !registry.pictures.contains(id) }
    }

    /// Closing a drawing asks: Cancel keeps the window, Delete removes the
    /// picture for good, and a picture as its file has it just closes.
    @Test func closingADrawingAsksFirst() async throws {
        let first = try #require(webViews().first)
        try await ready(first)
        let drawn = try await newWindow(besides: first)
        let id = try #require(WindowRegistry.shared.pictures.last)
        _ = try await drawn.evaluateJavaScript("window.paintForever.newImage(78, 55); window.paintForever.fill(5, 5, { color: '#ff0000' }); 1")
        try await until(first, "(await \(savedPictures)).includes('\(id)')")

        let window = try #require(drawn.window)
        try await close(window) { window.attachedSheet != nil }
        #expect(buttons(in: window.attachedSheet) == ["Save…", "Delete", "Cancel"])
        try press("Cancel", in: window.attachedSheet)
        try await until { window.attachedSheet == nil }
        #expect(window.isVisible)

        try await close(window) { window.attachedSheet != nil }
        try press("Delete", in: window.attachedSheet)
        try await until { !window.isVisible }
        try await Task.sleep(for: .seconds(2.5)) // longer than an autosave
        try await until(first, "!(await \(savedPictures)).includes('\(id)')")
    }

    @Test func aSavedPictureClosesWithoutAsking() async throws {
        let first = try #require(webViews().first)
        try await ready(first)
        let drawn = try await newWindow(besides: first)
        let window = try #require(drawn.window)
        let draw = "window.paintForever.fill(5, 5, { color: '#ff0000' }); 1"
        _ = try await drawn.evaluateJavaScript(draw)
        // What File > Save does in the page, around writing the file.
        let save = "await window.paintDesktopRun('encodeImage', 'png'); await window.paintDesktopRun('savedAs', 'red.png')"
        _ = try await drawn.callAsyncJavaScript(save, contentWorld: .page)

        // Changed after saving: only the changes are at stake.
        _ = try await drawn.evaluateJavaScript("window.paintForever.fill(5, 5, { color: '#0000ff' }); 1")
        try await close(window) { window.attachedSheet != nil }
        #expect(buttons(in: window.attachedSheet) == ["Save", "Discard Changes", "Cancel"])
        try press("Cancel", in: window.attachedSheet)
        try await until { window.attachedSheet == nil }

        // Undone back to what the file has.
        _ = try await drawn.evaluateJavaScript("window.paintForever.undo(); 1")
        try await close(window) { !window.isVisible }
        #expect(window.attachedSheet == nil)
    }

    /// A file from the Dock's menu gets a window of its own, is on the recent
    /// list, and opened again only comes to the front.
    @Test func aFileFromTheDockOpensInItsOwnWindow() async throws {
        let first = try #require(webViews().first)
        try await ready(first)
        let image = try #require(NSBitmapImageRep(
            bitmapDataPlanes: nil, pixelsWide: 33, pixelsHigh: 22, bitsPerSample: 8, samplesPerPixel: 4,
            hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0
        ))
        let url = FileManager.default.temporaryDirectory.appending(path: "dock-\(UUID().uuidString).png")
        try #require(image.representation(using: .png, properties: [:])).write(to: url)
        defer { try? FileManager.default.removeItem(at: url) }

        NSApp.delegate?.application?(NSApp, open: [url])
        try await until { webViews().count == 2 }
        let second = try #require(webViews().first { $0 !== first })
        try await ready(second)
        try await until(second, "window.paintForever.getState().width === 33")
        try await until { RecentFiles.shared.urls.first == url }

        NSApp.delegate?.application?(NSApp, open: [url])
        try await Task.sleep(for: .seconds(1))
        #expect(webViews().count == 2)

        // Nothing was drawn, so it closes without asking.
        let window = try #require(second.window)
        try await close(window) { !window.isVisible }
        #expect(window.attachedSheet == nil)
    }

    /// JavaScript for the ids of the pictures saved in the app's storage.
    private let savedPictures = """
        new Promise((resolve) => {
          const open = indexedDB.open('paint-forever')
          open.onsuccess = () => {
            const all = open.result.transaction('manifests').objectStore('manifests').getAllKeys()
            all.onsuccess = () => (open.result.close(), resolve(all.result))
          }
        })
        """

    private func newWindow(besides first: WKWebView) async throws -> WKWebView {
        let menu = try #require(NSApp.mainMenu?.items.first { $0.submenu?.title == "File" }?.submenu)
        menu.update()
        menu.performActionForItem(at: try #require(menu.items.firstIndex { $0.title == "New Window" }))
        try await until { webViews().count == 2 }
        let second = try #require(webViews().first { $0 !== first })
        try await ready(second)
        try await until { (second.window?.delegate as? CloseGuard) != nil }
        return second
    }

    /// Clicks Close until it takes effect: right after Cancel, the window
    /// ignores it for a moment, while the previous question ends.
    private func close(_ window: NSWindow, until done: () -> Bool) async throws {
        for _ in 0..<5 where !done() {
            window.performClose(nil)
            for _ in 0..<20 where !done() { try await Task.sleep(for: .milliseconds(100)) }
        }
        try #require(done())
    }

    private func allButtons(in sheet: NSWindow?) -> [NSButton] {
        func find(_ view: NSView) -> [NSButton] { (view as? NSButton).map { [$0] } ?? view.subviews.flatMap(find) }
        return sheet?.contentView.map(find) ?? []
    }

    private func buttons(in sheet: NSWindow?) -> Set<String> {
        Set(allButtons(in: sheet).map(\.title).filter { !$0.isEmpty })
    }

    private func press(_ title: String, in sheet: NSWindow?) throws {
        try #require(allButtons(in: sheet).first { $0.title == title }).performClick(nil)
    }

    /// The web views of the app's open windows.
    private func webViews() -> [WKWebView] {
        func find(_ view: NSView) -> WKWebView? {
            (view as? WKWebView) ?? view.subviews.lazy.compactMap(find).first
        }
        return NSApp.windows.filter { $0.isVisible && $0.styleMask.contains(.resizable) }.compactMap { $0.contentView.flatMap(find) }
    }

    private func ready(_ webView: WKWebView) async throws {
        try await until(webView, "typeof window.paintForever === 'object' && typeof window.paintDesktopRun === 'function'")
    }

    private func until(_ webView: WKWebView, _ condition: String) async throws {
        for _ in 0..<100 {
            if try await webView.callAsyncJavaScript("return \(condition)", contentWorld: .page) as? Bool == true { return }
            try await Task.sleep(for: .milliseconds(100))
        }
        Issue.record("not met: \(condition)")
        throw CancellationError()
    }

    private func until(sourceLocation: SourceLocation = #_sourceLocation, _ condition: () -> Bool) async throws {
        for _ in 0..<100 where !condition() { try await Task.sleep(for: .milliseconds(100)) }
        try #require(condition(), sourceLocation: sourceLocation)
    }
}
