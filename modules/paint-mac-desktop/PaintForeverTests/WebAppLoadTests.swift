import Foundation
import Testing
import WebKit
@testable import PaintForever

/// The bundled web app in a real WKWebView, as the window shows it: the page
/// loads, the WASM core starts, and the browser features the app relies on
/// work under the `app://` scheme. Runs inside the app (the test host), so
/// `Resources/web` is the real build.
@MainActor
@Suite(.serialized)
struct WebAppLoadTests {
    let webView: WKWebView
    let window: NSWindow

    init() async throws {
        let root = try #require(WebResource.bundledRoot, "the app bundle has no Resources/web")
        webView = WebViewFactory.make(root: root)
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1280, height: 860), styleMask: [.titled], backing: .buffered, defer: false)
        window.contentView = webView
        webView.load(URLRequest(url: WebResource.startURL))
        try await waitFor("typeof window.paintForever === 'object'", timeout: 30)
    }

    /// Polls a JavaScript condition until it is true.
    func waitFor(_ condition: String, timeout: TimeInterval) async throws {
        let deadline = Date().addingTimeInterval(timeout)
        while Date() < deadline {
            if (try? await webView.evaluateJavaScript(condition)) as? Bool == true { return }
            try await Task.sleep(for: .milliseconds(200))
        }
        let state = (try? await webView.evaluateJavaScript(
            "[document.readyState, location.href, document.title, document.body?.innerText.slice(0, 200)].join(' | ')"
        )) as? String
        Issue.record("timed out waiting for: \(condition); page: \(state ?? "no answer"), url: \(webView.url?.absoluteString ?? "none")")
        throw CancellationError()
    }

    func js<T>(_ body: String, as type: T.Type = T.self) async throws -> T {
        let value = try await webView.callAsyncJavaScript(body, contentWorld: .page)
        return try #require(value as? T, "unexpected result \(String(describing: value)) for: \(body)")
    }

    @Test func coreDrawsThroughThePageAPI() async throws {
        let dark: Bool = try await js("""
            const pf = window.paintForever
            pf.newImage(120, 80)
            pf.line(10, 40, 110, 40, { color: '#000000', size: 3 })
            const [r, g, b] = pf.getPixel(60, 40)
            return r + g + b < 100
            """)
        #expect(dark)
    }

    @Test func pageIsASecureContextWithStorageAndLocks() async throws {
        #expect(try await js("return window.isSecureContext", as: Bool.self))
        #expect(try await js("return location.origin", as: String.self) == "app://paint")
        #expect(try await js("return typeof navigator.locks?.request === 'function'", as: Bool.self))
        let stored: String = try await js("""
            sessionStorage.setItem('probe', 'ok')
            const db = await new Promise((resolve, reject) => {
              const req = indexedDB.open('shell-probe', 1)
              req.onupgradeneeded = () => req.result.createObjectStore('s')
              req.onsuccess = () => resolve(req.result)
              req.onerror = () => reject(req.error)
            })
            await new Promise((resolve, reject) => {
              const tx = db.transaction('s', 'readwrite')
              tx.objectStore('s').put('ok', 'k')
              tx.oncomplete = resolve
              tx.onerror = () => reject(tx.error)
            })
            db.close()
            return sessionStorage.getItem('probe')
            """)
        #expect(stored == "ok")
    }

    @Test func versionFileIsServed() async throws {
        let build: String = try await js("return (await (await fetch('/version.json')).json()).build")
        #expect(!build.isEmpty)
    }
}
