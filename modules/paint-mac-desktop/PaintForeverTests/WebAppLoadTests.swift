import AppKit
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
    /// On a private pasteboard, so tests never touch the user's clipboard.
    let bridge = DesktopBridge(pasteboard: NSPasteboard(name: NSPasteboard.Name("paintforever-tests-\(UUID().uuidString)")))

    init() async throws {
        let root = try #require(WebResource.bundledRoot, "the app bundle has no Resources/web")
        webView = WebViewFactory.make(root: root, bridge: bridge)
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

    // MARK: The desktop app bridge (DesktopBridge, paint-web src/platform/desktopPlatform.ts)

    @Test func pageKnowsItRunsInTheDesktopAppAndHidesItsFileMenu() async throws {
        #expect(try await js("return window.paintDesktop?.os", as: String.self) == "mac")
        #expect(try await js("return document.querySelector('.file-menu') === null && document.querySelector('.help-button') === null", as: Bool.self))
        #expect(try await js("return document.querySelector('[title^=\"Save\"]').title", as: String.self) == "Save (⌘S)")
    }

    @Test func theBridgeIsReadyOnceTheEditorRenders() async throws {
        try await until { bridge.isReady }
    }

    @Test func undoStateReachesTheMenus() async throws {
        let _: Bool = try await js("window.paintForever.newImage(100, 80); return true")
        try await waitFor("true", timeout: 1)
        #expect(!bridge.canUndo)
        let _: Bool = try await js("window.paintForever.line(5, 5, 90, 70, { color: '#000000', size: 2 }); return true")
        try await until { bridge.canUndo }
        await bridge.run("undo")
        try await until { !bridge.canUndo && bridge.canRedo }
    }

    @Test func copyPutsTheSelectionOnThePasteboardAsPNG() async throws {
        let _: Bool = try await js("""
            const pf = window.paintForever
            pf.newImage(100, 80)
            pf.fill(1, 1, { color: '#ff0000' })
            pf.select(10, 10, 30, 20)
            return true
            """)
        try await until { bridge.hasSelection }
        await bridge.copy()
        let png = try #require(bridge.pasteboard.data(forType: .png))
        let image = try #require(NSBitmapImageRep(data: png))
        #expect(image.pixelsWide == 30 && image.pixelsHigh == 20)
        #expect(bridge.pasteboard.data(forType: .tiff) != nil)
    }

    @Test func pasteTakesAnImageFromThePasteboard() async throws {
        let _: Bool = try await js("window.paintForever.newImage(100, 80); return true")
        let image = try #require(NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: 12, pixelsHigh: 9, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0))
        let bytes = try #require(image.bitmapData)
        for i in 0..<(image.bytesPerRow * 9 / 4) { (bytes[i * 4], bytes[i * 4 + 1], bytes[i * 4 + 2], bytes[i * 4 + 3]) = (0, 0, 255, 255) }
        // TIFF only, as screenshots and Preview put it: the bridge converts.
        bridge.pasteboard.clearContents()
        bridge.pasteboard.setData(image.tiffRepresentation, forType: .tiff)
        await bridge.paste()
        try await until { bridge.hasSelection }
        // The pasted image floats as the selection; copying it back gives the same pixels.
        bridge.pasteboard.clearContents()
        await bridge.copy()
        let png = try #require(bridge.pasteboard.data(forType: .png))
        let copied = try #require(NSBitmapImageRep(data: png))
        #expect(copied.pixelsWide == 12 && copied.pixelsHigh == 9)
        let color = try #require(copied.colorAt(x: 5, y: 5)?.usingColorSpace(.deviceRGB))
        #expect(color.blueComponent > 0.9 && color.redComponent < 0.1)
    }

    @Test func menuCommandsRunInThePage() async throws {
        let _: Bool = try await js("window.paintForever.newImage(100, 80); return true")
        await bridge.run("rotate-right")
        #expect(try await js("return window.paintForever.getState().width", as: Int.self) == 80)
    }

    @Test func saveWritesThePictureAsPNGOrJPEG() async throws {
        let _: Bool = try await js("window.paintForever.newImage(40, 30); return true")
        let folder = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: folder) }

        let png = folder.appending(path: "picture.png")
        await bridge.write(.png, to: png)
        #expect(try Data(contentsOf: png).starts(with: [0x89, 0x50, 0x4E, 0x47]))
        #expect(bridge.fileURL == png)
        #expect(try await js("return document.title", as: String.self) == "picture.png - Paint")

        let jpeg = folder.appending(path: "picture.jpg")
        await bridge.write(.jpeg, to: jpeg)
        #expect(try Data(contentsOf: jpeg).starts(with: [0xFF, 0xD8, 0xFF]))
        #expect(NSImage(contentsOf: jpeg)?.size == NSSize(width: 40, height: 30))
        #expect(try await js("return document.title", as: String.self) == "picture.jpg - Paint")
    }

    @Test func saveAsAlwaysUsesTheChosenFormatsExtension() {
        let folder = URL(filePath: "/tmp/pictures")
        #expect(DesktopBridge.url(folder.appending(path: "a.jpg"), for: .png).lastPathComponent == "a.png")
        #expect(DesktopBridge.url(folder.appending(path: "a.png"), for: .jpeg).lastPathComponent == "a.jpg")
        #expect(DesktopBridge.url(folder.appending(path: "a.JPEG"), for: .jpeg).lastPathComponent == "a.JPEG")
        #expect(DesktopBridge.url(folder.appending(path: "my.notes"), for: .png).lastPathComponent == "my.notes.png")
    }

    @Test func openReplacesThePictureAndRemembersTheFile() async throws {
        let image = NSBitmapImageRep(
            bitmapDataPlanes: nil, pixelsWide: 30, pixelsHigh: 20, bitsPerSample: 8, samplesPerPixel: 4,
            hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0
        )
        let png = try #require(image?.representation(using: .png, properties: [:]))
        let url = URL(filePath: "/tmp/opened.png")
        bridge.pendingOpenURL = url
        let file = ["name": "opened.png", "type": "image/png", "data": png.base64EncodedString()]
        let json = String(decoding: try JSONSerialization.data(withJSONObject: file), as: UTF8.self)
        await bridge.run("openImage", json)
        #expect(try await js("return window.paintForever.getState().width", as: Int.self) == 30)
        #expect(try await js("return document.title", as: String.self) == "opened.png - Paint")
        try await until { bridge.fileURL == url }
    }

    @Test func newPictureForgetsTheWindowsFile() async throws {
        bridge.fileURL = URL(filePath: "/tmp/old.png")
        await bridge.run("newPicture")
        try await until { bridge.fileURL == nil }
    }

    /// Waits for a condition the page's messages make true.
    func until(timeout: TimeInterval = 5, _ condition: () -> Bool) async throws {
        let deadline = Date().addingTimeInterval(timeout)
        while !condition() {
            if Date() > deadline {
                Issue.record("condition not met in \(timeout) s")
                throw CancellationError()
            }
            try await Task.sleep(for: .milliseconds(50))
        }
    }
}
