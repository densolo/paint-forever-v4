import Foundation
import Testing
import WebKit
@testable import PaintForever

/// Each window's picture, in real web views: the page uses the window's id,
/// and a window's picture comes back when its web view is created again, as
/// after quitting and relaunching the app.
@MainActor
@Suite(.serialized)
struct WindowPictureTests {
    /// A window's web view, showing the picture `id`.
    @MainActor
    final class Page {
        let webView: WKWebView
        let window: NSWindow

        init(id: String, keep: [String] = []) async throws {
            let root = try #require(WebResource.bundledRoot)
            webView = WebViewFactory.make(root: root, bridge: DesktopBridge(windowId: id, keep: keep))
            window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1000, height: 700), styleMask: [.titled], backing: .buffered, defer: false)
            window.contentView = webView
            webView.load(URLRequest(url: WebResource.startURL))
            let deadline = Date().addingTimeInterval(30)
            while (try? await webView.evaluateJavaScript("typeof window.paintForever === 'object'")) as? Bool != true {
                if Date() > deadline { Issue.record("the page didn't load"); throw CancellationError() }
                try await Task.sleep(for: .milliseconds(200))
            }
        }

        func js<T>(_ body: String, as type: T.Type = T.self) async throws -> T {
            let value = try await webView.callAsyncJavaScript(body, contentWorld: .page)
            return try #require(value as? T, "unexpected result \(String(describing: value)) for: \(body)")
        }

        func pixel(_ x: Int, _ y: Int) async throws -> [Int] {
            try await js("return Array.from(window.paintForever.getPixel(\(x), \(y)))")
        }

        /// Waits for the autosave (1 s after the last change), then closes the page.
        func close() async throws {
            try await Task.sleep(for: .milliseconds(2500))
            webView.load(URLRequest(url: URL(string: "about:blank")!))
            try await Task.sleep(for: .milliseconds(500))
            window.contentView = nil
        }
    }

    @Test func thePageUsesTheWindowsPicture() async throws {
        let id = UUID().uuidString
        let page = try await Page(id: id, keep: ["other"])
        #expect(try await page.js("return window.paintDesktop.windowId", as: String.self) == id)
        #expect(try await page.js("return window.paintDesktop.keep.join()", as: String.self) == "other")
    }

    @Test func eachWindowGetsItsOwnPictureBack() async throws {
        let a = UUID().uuidString, b = UUID().uuidString
        let pageA = try await Page(id: a)
        let pageB = try await Page(id: b, keep: [a])
        let _: Bool = try await pageA.js("const pf = window.paintForever; pf.newImage(200, 100); pf.fill(5, 5, { color: '#ff0000' }); return true")
        let _: Bool = try await pageB.js("const pf = window.paintForever; pf.newImage(300, 150); pf.fill(5, 5, { color: '#0000ff' }); return true")
        try await pageA.close()
        try await pageB.close()

        let againB = try await Page(id: b, keep: [a])
        let againA = try await Page(id: a, keep: [b])
        #expect(try await againA.pixel(5, 5) == [255, 0, 0, 255])
        #expect(try await againA.js("return window.paintForever.getState().width", as: Int.self) == 200)
        #expect(try await againB.pixel(5, 5) == [0, 0, 255, 255])
        #expect(try await againB.js("return window.paintForever.getState().width", as: Int.self) == 300)
    }
}
