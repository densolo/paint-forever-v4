import AppKit
import Observation
import OSLog
import WebKit

/// What Copy or Cut returned from the page, for the pasteboard.
enum DesktopResult: Sendable, Equatable {
    case image(png: Data)
    case text(String)

    /// Parses the page's `{kind: 'image', png}` / `{kind: 'text', text}`.
    init?(_ value: Any?) {
        guard let dict = value as? [String: Any], let kind = dict["kind"] as? String else { return nil }
        if kind == "image", let base64 = dict["png"] as? String, let png = Data(base64Encoded: base64) {
            self = .image(png: png)
        } else if kind == "text", let text = dict["text"] as? String {
            self = .text(text)
        } else {
            return nil
        }
    }
}

/// The link between one window's web app and the menu bar (`paint-web/src/platform/desktopPlatform.ts`).
///
/// - Before the page loads it injects `window.paintDesktop`, which makes the web
///   app hide its own File menu and Help link, and a script that sends
///   JavaScript errors here for the system log.
/// - The web app posts its undo and selection state (menu items enable from
///   it), images and text to copy, and paste requests.
/// - Menu commands run through `window.paintDesktopRun(command, arg)`.
@Observable
final class DesktopBridge: NSObject, WKScriptMessageHandler {
    static let handlerName = "paintDesktop"
    static let log = Logger(subsystem: "app.dc8.paintforever", category: "web")

    private(set) var canUndo = false
    private(set) var canRedo = false
    private(set) var hasSelection = false
    /// The editor is on screen: the page sends its first state once it renders.
    private(set) var isReady = false
    /// The window title: the page's title when it names a file ("x.png - Paint").
    private(set) var title = "Paint Forever"

    @ObservationIgnored weak var webView: WKWebView? {
        didSet { observeTitle() }
    }
    @ObservationIgnored let pasteboard: NSPasteboard
    /// The picture this window shows (the page's tab id).
    @ObservationIgnored let windowId: String
    /// Pictures of other windows, which the page's housekeeping must keep.
    @ObservationIgnored let keep: [String]
    @ObservationIgnored private var titleObservation: NSKeyValueObservation?

    init(windowId: String = UUID().uuidString, keep: [String] = [], pasteboard: NSPasteboard = .general) {
        self.windowId = windowId
        self.keep = keep
        self.pasteboard = pasteboard
    }

    private func observeTitle() {
        titleObservation = webView?.observe(\.title, options: [.new]) { [weak self] webView, _ in
            // The title belongs to the main actor: read it there.
            Task { @MainActor in
                let pageTitle = webView.title ?? ""
                self?.title = pageTitle.hasSuffix(" - Paint") ? pageTitle : "Paint Forever"
            }
        }
    }

    /// Adds the injected script and the message handler to a configuration.
    func install(in configuration: WKWebViewConfiguration) {
        let controller = configuration.userContentController
        controller.addUserScript(WKUserScript(source: startScript, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        controller.add(self, name: Self.handlerName)
    }

    /// `window.paintDesktop` for this window, and the error forwarder.
    var startScript: String {
        let info: [String: Any] = ["os": "mac", "windowId": windowId, "keep": keep]
        let json = (try? JSONSerialization.data(withJSONObject: info)).flatMap { String(data: $0, encoding: .utf8) } ?? "{}"
        return """
        window.paintDesktop = Object.freeze(\(json));
        (() => {
          const post = (message) => window.webkit.messageHandlers.\(Self.handlerName).postMessage(message);
          window.addEventListener('error', (e) =>
            post({ type: 'log', message: String(e.message), stack: String(e.error?.stack ?? '') }));
          window.addEventListener('unhandledrejection', (e) =>
            post({ type: 'log', message: String(e.reason?.message ?? e.reason), stack: String(e.reason?.stack ?? '') }));
        })();
        """
    }

    // MARK: Menu commands

    /// Runs a command in the web app; returns what it answered (Copy, Cut).
    @discardableResult
    func run(_ command: String, _ arg: String? = nil) async -> DesktopResult? {
        guard let webView else { return nil }
        do {
            let result = try await webView.callAsyncJavaScript(
                "return window.paintDesktopRun ? await window.paintDesktopRun(command, arg ?? undefined) : null",
                arguments: ["command": command, "arg": arg ?? NSNull()],
                contentWorld: .page
            )
            return DesktopResult(result)
        } catch {
            Self.log.error("command \(command, privacy: .public) failed: \(error.localizedDescription, privacy: .public)")
            return nil
        }
    }

    func copy() async { write(await run("copy")) }
    func cut() async { write(await run("cut")) }

    /// Pastes an image from the pasteboard onto the picture, or text into the
    /// text box being edited.
    func paste() async {
        if let png = Self.pngData(from: pasteboard) {
            await run("pasteImage", png.base64EncodedString())
        } else if let text = pasteboard.string(forType: .string) {
            await run("pasteText", text)
        }
    }

    // MARK: Pasteboard

    /// Writes what Copy or Cut returned.
    func write(_ result: DesktopResult?) {
        switch result {
        case let .image(png): writeImage(png)
        case let .text(text):
            pasteboard.clearContents()
            pasteboard.setString(text, forType: .string)
        case nil: break
        }
    }

    /// Puts a PNG on the pasteboard as PNG and TIFF, so every app can paste it.
    func writeImage(_ png: Data) {
        pasteboard.clearContents()
        pasteboard.setData(png, forType: .png)
        if let tiff = NSImage(data: png)?.tiffRepresentation {
            pasteboard.setData(tiff, forType: .tiff)
        }
    }

    /// The pasteboard's image as PNG: PNG as is, anything else AppKit reads
    /// (TIFF from screenshots and Preview, PDF, files) converted.
    static func pngData(from pasteboard: NSPasteboard) -> Data? {
        if let png = pasteboard.data(forType: .png) { return png }
        guard let image = NSImage(pasteboard: pasteboard),
              let tiff = image.tiffRepresentation,
              let bitmap = NSBitmapImageRep(data: tiff)
        else { return nil }
        return bitmap.representation(using: .png, properties: [:])
    }

    // MARK: Messages from the page

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any], let type = body["type"] as? String else { return }
        switch type {
        case "state":
            isReady = true
            canUndo = body["canUndo"] as? Bool ?? false
            canRedo = body["canRedo"] as? Bool ?? false
            hasSelection = body["hasSelection"] as? Bool ?? false
        case "copyImage":
            if let base64 = body["png"] as? String, let data = Data(base64Encoded: base64) { writeImage(data) }
        case "copyText":
            if let text = body["text"] as? String { write(.text(text)) }
        case "paste":
            Task { await paste() }
        case "log":
            let text = body["message"] as? String ?? "?"
            let stack = body["stack"] as? String ?? ""
            Self.log.error("\(text, privacy: .public)\n\(stack, privacy: .public)")
        default:
            Self.log.debug("unknown message \(type, privacy: .public)")
        }
    }
}
