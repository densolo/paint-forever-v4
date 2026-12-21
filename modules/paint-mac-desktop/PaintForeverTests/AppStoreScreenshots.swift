import AppKit
import Foundation
import Testing
import WebKit
@testable import PaintForever

/// App Store screenshots (2880 × 1800, the Mac App Store size) of the real
/// app: a window with the native title bar around the bundled web app, with
/// pictures drawn through `window.paintForever`. Opt-in: runs only with
/// `PF_APP_STORE_SCREENSHOTS=1` (`just app-store-screenshots` sets it), and
/// writes the PNGs to the app container's temporary folder, whose path it
/// prints as `SCREENSHOTS_DIR=…`.
///
/// Captured without screen-recording permission: the title bar from the
/// window's frame view (`cacheDisplay`), the page from `takeSnapshot`.
@MainActor
@Suite(.serialized, .enabled(if: ProcessInfo.processInfo.environment["PF_APP_STORE_SCREENSHOTS"] == "1"))
struct AppStoreScreenshots {
    static let size = NSSize(width: 1440, height: 900)
    static let pixels = (width: 2880, height: 1800)

    let webView: WKWebView
    let window: NSWindow
    let bridge = DesktopBridge(
        windowId: "app-store-screenshots",
        pasteboard: NSPasteboard(name: NSPasteboard.Name("paintforever-screenshots-\(UUID().uuidString)"))
    )
    let out: URL

    init() async throws {
        let root = try #require(WebResource.bundledRoot, "the app bundle has no Resources/web")
        webView = WebViewFactory.make(root: root, bridge: bridge)
        window = FullSizeWindow(
            contentRect: NSRect(origin: .zero, size: Self.size),
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered, defer: false
        )
        window.title = "Paint Forever"
        // The real mouse must not reach the page (the status bar would show its position).
        window.ignoresMouseEvents = true
        // The whole frame, title bar included, is 1440 × 900 points.
        let frame = NSRect(origin: NSPoint(x: 40, y: 40), size: Self.size)
        window.setFrame(frame, display: true)
        window.contentView = webView
        NSApp.activate(ignoringOtherApps: true)
        window.makeKeyAndOrderFront(nil)
        out = FileManager.default.temporaryDirectory.appendingPathComponent("app-store-screenshots")
        try FileManager.default.createDirectory(at: out, withIntermediateDirectories: true)
        webView.load(URLRequest(url: WebResource.startURL))
        try await waitFor(webView, "typeof window.paintForever === 'object' && !!document.querySelector('.ribbon')")
    }

    // MARK: - Scenes

    @Test func drawing() async throws {
        try await run(Self.scene)
        try await capture("1-drawing")
    }

    @Test func annotation() async throws {
        let (png, box) = try await helpPageShot()
        try await run("""
            const pf = window.paintForever
            pf.newImage(1100, 560)
            const s = 680 / 900
            await pf.pasteImage('data:image/png;base64,\(png)', { x: 20, y: 20, width: 680 })
            await pf.pasteImage('icon-256.png', { x: 900, y: 40, width: 128 })
            const box = { x: 20 + \(box.x) * s - 18, y: 20 + \(box.y) * s - 16, w: \(box.width) * s + 36, h: \(box.height) * s + 32 }
            pf.shape('rounded-rectangle', box.x, box.y, box.w, box.h, { outline: '#d9534f', fill: false, size: 4 })
            pf.shape('arrow-left', box.x + box.w + 16, box.y + box.h / 2 - 28, 150, 56, { outline: false, fill: '#d9534f' })
            pf.text(box.x + box.w + 10, box.y + box.h / 2 + 40, 'Mark up\\nscreenshots', { size: 28, bold: true, color: '#d9534f' })
            """)
        try await capture("2-annotate")
    }

    @Test func brushes() async throws {
        try await run(Self.brushStrokes)
        try await run("document.querySelector('button[title^=\"Brushes\"]').click()")
        try await waitFor(webView, "!!document.querySelector('.brush-grid')")
        try await capture("3-brushes")
    }

    /// A collage: two pictures side by side on a canvas made bigger by
    /// dragging its corner (the grip at the bottom right), with a caption.
    @Test func collage() async throws {
        let (help, _) = try await helpPageShot()
        try await run(Self.scene)
        try await run("""
            const pf = window.paintForever
            const scene = await pf.getImage()
            pf.newImage(1240, 640)
            await pf.pasteImage(scene, { x: 20, y: 20, width: 600 })
            await pf.pasteImage('data:image/png;base64,\(help)', { x: 640, y: 20, width: 580 })
            pf.shape('rectangle', 640, 20, 580, 361, { outline: '#c8d1e0', fill: false, size: 1 })
            pf.text(20, 350, 'Before and after, side by side', { size: 30, bold: true, color: '#1d3557' })
            pf.text(20, 400, 'Paste pictures next to each other, add a caption, copy it out.', { size: 20, color: '#333333' })
            pf.text(980, 560, 'Drag the corner\\nfor more room  ↘', { size: 22, bold: true, color: '#d9534f' })
            """)
        try await capture("4-collage")
    }

    // MARK: - Pictures (from scripts/readme-screenshots.mjs)

    static let scene = """
        const pf = window.paintForever
        pf.newImage(1000, 500)
        pf.fill(5, 5, { color: '#a5d7e9' })
        pf.shape('oval', 760, 40, 120, 120, { outline: '#ff8000', fill: '#f9c93b', size: 3 })
        for (const [x0, y0, x1, y1] of [[820, 18, 820, 0], [820, 182, 820, 200], [738, 100, 718, 100], [902, 100, 922, 100],
          [762, 42, 748, 28], [878, 42, 892, 28], [762, 158, 748, 172], [878, 158, 892, 172]]) {
          pf.line(x0, y0, x1, y1, { color: '#ff8000', size: 3 })
        }
        for (const [x, y, w, h] of [[90, 50, 120, 50], [140, 35, 110, 55], [190, 55, 100, 40], [470, 80, 90, 40], [510, 68, 90, 45]]) {
          pf.shape('oval', x, y, w, h, { outline: false, fill: '#ffffff' })
        }
        pf.shape('oval', -200, 330, 760, 360, { outline: false, fill: '#8cc63f' })
        pf.shape('oval', 380, 360, 820, 340, { outline: false, fill: '#bfe242' })
        pf.shape('rectangle', 170, 250, 210, 150, { outline: '#7f1b1b', fill: '#f5b3c8', size: 3 })
        pf.shape('triangle', 150, 165, 250, 88, { outline: '#7f1b1b', fill: '#b5513a', size: 3 })
        pf.shape('rectangle', 250, 320, 50, 80, { outline: '#7f1b1b', fill: '#7f4f2a', size: 3 })
        pf.shape('rectangle', 190, 280, 44, 40, { outline: '#7f1b1b', fill: '#a5d7e9', size: 3 })
        pf.shape('rectangle', 316, 280, 44, 40, { outline: '#7f1b1b', fill: '#a5d7e9', size: 3 })
        pf.shape('rectangle', 660, 250, 26, 120, { outline: '#4a2c17', fill: '#7f4f2a', size: 2 })
        pf.shape('oval', 600, 150, 150, 130, { outline: '#2f6b1f', fill: '#3f9a2a', size: 3 })
        pf.brush([[630, 200], [660, 180], [700, 210], [720, 190]], { style: 'crayon', color: '#2f6b1f', size: 16 })
        pf.brush([[620, 240], [670, 230], [720, 250]], { style: 'crayon', color: '#5fbf3a', size: 16 })
        for (const [x, y, c] of [[470, 430, '#e81123'], [520, 450, '#ffffff'], [570, 425, '#f9c93b'], [800, 440, '#e81123'], [860, 420, '#c6c0e5']]) {
          pf.brush([[x, y], [x + 1, y]], { style: 'oil', color: c, size: 16 })
        }
        pf.brush([[620, 478], [700, 468], [780, 480]], { style: 'airbrush', color: '#5c8f1f', size: 24 })
        pf.pencil([[400, 120], [410, 112], [420, 120], [430, 112], [440, 120]], { color: '#333333' })
        pf.pencil([[300, 150], [308, 144], [316, 150], [324, 144], [332, 150]], { color: '#333333' })
        pf.shape('star-5', 940, 440, 44, 44, { outline: '#ff8000', fill: '#f9c93b', size: 2 })
        pf.text(24, 440, 'Paint Forever', { size: 30, bold: true, color: '#1d3557' })
        """

    /// A wavy stroke of every brush style, in colors, labeled.
    static let brushStrokes = """
        const pf = window.paintForever
        pf.newImage(1000, 560)
        const styles = ['brush', 'calligraphy-1', 'calligraphy-2', 'airbrush', 'oil', 'crayon', 'marker', 'natural-pencil', 'watercolor']
        const colors = ['#1979ca', '#e81123', '#7f1b1b', '#22b14c', '#ff8000', '#a349a4', '#00a2e8', '#333333', '#3f48cc']
        styles.forEach((style, i) => {
          const y = 40 + i * 58
          const points = []
          for (let x = 200; x <= 940; x += 10) points.push([x, y + Math.sin((x - 200) / 60) * 14])
          pf.brush(points, { style, color: colors[i], size: style === 'airbrush' ? 24 : 12 })
          pf.text(24, y - 12, style.replace('-', ' '), { size: 18, color: '#333333' })
        })
        """

    // MARK: - Helpers

    /// The bundled help page as a PNG (base64), and the rectangle of its
    /// "everyday flow" section in page pixels, for the annotation scene.
    func helpPageShot() async throws -> (String, (x: Double, y: Double, width: Double, height: Double)) {
        let root = try #require(WebResource.bundledRoot)
        let help = WebViewFactory.make(root: root)
        let helpWindow = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 900, height: 560), styleMask: [.titled], backing: .buffered, defer: false)
        helpWindow.contentView = help
        let url = URL(string: "\(WebResource.scheme)://\(WebResource.host)/help.html")!
        help.load(URLRequest(url: url))
        try await waitFor(help, "document.readyState === 'complete' && !!document.querySelector('h2')")
        try await Task.sleep(for: .milliseconds(300))
        let answer = try await help.callAsyncJavaScript("""
            const h = [...document.querySelectorAll('h2')].find((e) => e.textContent.includes('everyday'))
            h.scrollIntoView()
            window.scrollBy(0, -40)
            const a = h.getBoundingClientRect(), b = h.nextElementSibling.getBoundingClientRect()
            return [Math.min(a.left, b.left), a.top, Math.max(a.right, b.right) - Math.min(a.left, b.left), b.bottom - a.top]
            """, contentWorld: .page)
        let rect = try #require(answer as? [Double])
        try await Task.sleep(for: .milliseconds(300))
        let config = WKSnapshotConfiguration()
        config.snapshotWidth = 900
        let image = try await help.takeSnapshot(configuration: config)
        let tiff = try #require(image.tiffRepresentation)
        let rep = try #require(NSBitmapImageRep(data: tiff))
        // At 1x, so 900 pixels wide as the paste scale expects.
        let scaled = try #require(NSBitmapImageRep(
            bitmapDataPlanes: nil, pixelsWide: 900, pixelsHigh: 560, bitsPerSample: 8, samplesPerPixel: 4,
            hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0))
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: scaled)
        rep.draw(in: NSRect(x: 0, y: 0, width: 900, height: 560))
        NSGraphicsContext.restoreGraphicsState()
        let png = try #require(scaled.representation(using: .png, properties: [:]))
        return (png.base64EncodedString(), (rect[0], rect[1], rect[2], rect[3]))
    }

    func run(_ body: String) async throws {
        _ = try await webView.callAsyncJavaScript(body, contentWorld: .page)
    }

    func waitFor(_ view: WKWebView, _ condition: String, timeout: TimeInterval = 30) async throws {
        let deadline = Date().addingTimeInterval(timeout)
        while Date() < deadline {
            if (try? await view.evaluateJavaScript(condition)) as? Bool == true { return }
            try await Task.sleep(for: .milliseconds(200))
        }
        Issue.record("timed out waiting for: \(condition)")
        throw CancellationError()
    }

    /// The window as a 2880 × 1800 PNG: the frame view (title bar) with the
    /// page's snapshot over the content area.
    func capture(_ name: String) async throws {
        try #require(window.frame.size == Self.size, "the window is \(window.frame.size), not \(Self.size)")
        // Active window (colored traffic lights), and the renderer's next frame.
        NSApp.activate(ignoringOtherApps: true)
        window.makeKeyAndOrderFront(nil)
        try await Task.sleep(for: .milliseconds(600))
        defer { window.orderOut(nil) }
        let page = try await webView.takeSnapshot(configuration: WKSnapshotConfiguration())
        let frameView = try #require(window.contentView?.superview)
        let chrome = try #require(frameView.bitmapImageRepForCachingDisplay(in: frameView.bounds))
        frameView.cacheDisplay(in: frameView.bounds, to: chrome)
        let pageRep = page.representations.first
        print("SCREENSHOT \(name): frame \(chrome.pixelsWide)×\(chrome.pixelsHigh) px, page \(pageRep?.pixelsWide ?? 0)×\(pageRep?.pixelsHigh ?? 0) px for \(page.size)")

        let out = try #require(NSBitmapImageRep(
            bitmapDataPlanes: nil, pixelsWide: Self.pixels.width, pixelsHigh: Self.pixels.height,
            bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
            colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0))
        out.size = Self.size // draw in points
        NSGraphicsContext.saveGraphicsState()
        let context = try #require(NSGraphicsContext(bitmapImageRep: out))
        NSGraphicsContext.current = context
        context.imageInterpolation = .high
        NSColor.white.setFill()
        NSRect(origin: .zero, size: Self.size).fill()
        chrome.draw(in: NSRect(origin: .zero, size: Self.size))
        let content = window.contentLayoutRect
        page.draw(in: content)
        NSGraphicsContext.restoreGraphicsState()

        let file = self.out.appendingPathComponent("\(name).png")
        let data = try #require(out.representation(using: .png, properties: [:]))
        try data.write(to: file)
        print("SCREENSHOTS_DIR=\(self.out.path)")
    }
}

/// A window macOS doesn't shrink to fit the screen, so the screenshots are
/// 1440 × 900 points on any display.
private final class FullSizeWindow: NSWindow {
    override func constrainFrameRect(_ frameRect: NSRect, to screen: NSScreen?) -> NSRect { frameRect }
}
