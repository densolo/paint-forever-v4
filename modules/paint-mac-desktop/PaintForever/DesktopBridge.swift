import AppKit
import Observation
import OSLog
import UniformTypeIdentifiers
import WebKit

/// What a menu command returned from the page: the selection for Copy or
/// Cut, or the encoded picture for Save.
enum DesktopResult: Sendable, Equatable {
    case image(png: Data)
    case text(String)
    case file(Data)
    case closing(unsaved: Bool, file: String?)

    /// Parses the page's `{kind: 'image', png}` / `{kind: 'text', text}`.
    init?(_ value: Any?) {
        guard let dict = value as? [String: Any], let kind = dict["kind"] as? String else { return nil }
        if kind == "image", let base64 = dict["png"] as? String, let png = Data(base64Encoded: base64) {
            self = .image(png: png)
        } else if kind == "text", let text = dict["text"] as? String {
            self = .text(text)
        } else if kind == "file", let base64 = dict["data"] as? String, let data = Data(base64Encoded: base64) {
            self = .file(data)
        } else if kind == "closing", let unsaved = dict["unsaved"] as? Bool {
            self = .closing(unsaved: unsaved, file: dict["file"] as? String)
        } else {
            return nil
        }
    }
}

/// The formats Save writes.
enum ImageFormat: String, CaseIterable, Sendable {
    case png, jpeg

    var type: UTType { self == .png ? .png : .jpeg }
    var label: String { self == .png ? "PNG" : "JPEG" }
    var fileExtension: String { self == .png ? "png" : "jpg" }

    /// The format a file's extension names, if Save can write it.
    init?(url: URL) {
        switch url.pathExtension.lowercased() {
        case "png": self = .png
        case "jpg", "jpeg": self = .jpeg
        default: return nil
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
    /// The file this window's picture was opened from or last saved to: Save writes back to it.
    @ObservationIgnored var fileURL: URL?
    /// The file the open panel just returned, until the page says it opened it.
    @ObservationIgnored var pendingOpenURL: URL?

    /// Opens a window for a picture (the window sets it): the page's Restore dialog.
    @ObservationIgnored var openPicture: (String) -> Void = { _ in }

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

    // MARK: Opening

    /// File > Open: the open panel, then the file goes to the page, which asks
    /// before it replaces a drawing.
    func open() async {
        let panel = NSOpenPanel()
        panel.allowedContentTypes = [.image]
        panel.canChooseDirectories = false
        if let folder = fileURL?.deletingLastPathComponent() { panel.directoryURL = folder }
        guard await present(panel) == .OK, let url = panel.url else { return }
        await open(url)
    }

    /// Opens a file from the open panel, File > Open Recent or the Dock.
    func open(_ url: URL) async {
        do {
            let data = try Data(contentsOf: url)
            let type = UTType(filenameExtension: url.pathExtension)?.preferredMIMEType ?? ""
            let file: [String: String] = ["name": url.lastPathComponent, "type": type, "data": data.base64EncodedString()]
            let json = try JSONSerialization.data(withJSONObject: file)
            pendingOpenURL = url
            await run("openImage", String(decoding: json, as: UTF8.self))
        } catch {
            _ = await WebViewCoordinator.ask(
                "The file couldn't be opened. \(error.localizedDescription)", buttons: ["OK"], in: webView?.window
            )
        }
    }

    /// Shows a panel as a sheet on the window (or on its own without one).
    private func present(_ panel: NSSavePanel) async -> NSApplication.ModalResponse {
        if let window = webView?.window { await panel.beginSheetModal(for: window) } else { await panel.begin() }
    }

    // MARK: Saving

    /// File > Save writes to the window's file; the first time, for a file
    /// Save can't write (GIF, HEIC...), and for File > Save As… the save
    /// panel asks where and in which format.
    /// Returns whether the picture was written.
    @discardableResult
    func save(asNew: Bool) async -> Bool {
        if !asNew, let url = fileURL, let format = ImageFormat(url: url) {
            return await write(format, to: url)
        } else if let (url, format) = await askWhereToSave() {
            return await write(format, to: url)
        }
        return false
    }

    /// The save panel, with a Format menu (PNG, JPEG) under the name.
    private func askWhereToSave() async -> (URL, ImageFormat)? {
        let panel = NSSavePanel()
        let format = fileURL.flatMap(ImageFormat.init(url:)) ?? .png
        let base = fileURL?.deletingPathExtension().lastPathComponent ?? pageFileName ?? "Untitled"
        let accessory = FormatAccessory(panel: panel, format: format)
        panel.accessoryView = accessory.view
        panel.allowedContentTypes = [format.type]
        panel.nameFieldStringValue = "\(base).\(format.fileExtension)"
        panel.isExtensionHidden = false
        panel.canCreateDirectories = true
        if let folder = fileURL?.deletingLastPathComponent() { panel.directoryURL = folder }
        guard await present(panel) == .OK, let url = panel.url else { return nil }
        let chosen = accessory.format
        // The panel can keep the old extension after the Format menu changed:
        // the file always gets the chosen format's, and if that names another
        // file than the panel checked, the question is asked here.
        let target = Self.url(url, for: chosen)
        if target != url, FileManager.default.fileExists(atPath: target.path(percentEncoded: false)) {
            let answer = await WebViewCoordinator.ask(
                "“\(target.lastPathComponent)” already exists. Do you want to replace it?",
                buttons: ["Replace", "Cancel"], in: webView?.window
            )
            guard answer == .alertFirstButtonReturn else { return nil }
        }
        return (target, chosen)
    }

    /// The name in the page's title, without extension: a restored picture
    /// remembers its file's name, but not where the file is.
    private var pageFileName: String? {
        guard title.hasSuffix(" - Paint") else { return nil }
        return URL(filePath: "/" + title.dropLast(" - Paint".count)).deletingPathExtension().lastPathComponent
    }

    /// `url` with the format's extension (`photo.jpg` → `photo.png`).
    static func url(_ url: URL, for format: ImageFormat) -> URL {
        if ImageFormat(url: url) == format { return url }
        let base = ImageFormat(url: url) == nil ? url : url.deletingPathExtension()
        return base.appendingPathExtension(format.fileExtension)
    }

    /// Asks the page for the picture in `format` and writes it to `url`.
    @discardableResult
    func write(_ format: ImageFormat, to url: URL) async -> Bool {
        guard case let .file(data)? = await run("encodeImage", format.rawValue) else { return false }
        do {
            // Not atomic: the sandbox allows the chosen file, not a temporary one beside it.
            try data.write(to: url)
            fileURL = url
            RecentFiles.shared.add(url)
            await run("savedAs", url.lastPathComponent)
            return true
        } catch {
            Self.log.error("save failed: \(error.localizedDescription, privacy: .public)")
            _ = await WebViewCoordinator.ask(
                "The picture couldn't be saved. \(error.localizedDescription)", buttons: ["OK"], in: webView?.window
            )
            return false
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
        case .file, .closing, nil: break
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
            if !isReady, let url = OpenFiles.shared.take(for: windowId) { Task { await open(url) } }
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
        case "open":
            Task { await open() }
        case "save":
            let asNew = body["saveAs"] as? Bool ?? false
            Task { await save(asNew: asNew) }
        case "file":
            if let name = body["name"] as? String, let url = pendingOpenURL, name == url.lastPathComponent {
                RecentFiles.shared.add(url)
            }
            // File > Open names the file the open panel returned; New Picture names none.
            let name = body["name"] as? String
            fileURL = name != nil && name == pendingOpenURL?.lastPathComponent ? pendingOpenURL : nil
            pendingOpenURL = nil
        case "openPicture":
            if let id = body["id"] as? String { openPicture(id) }
        case "log":
            let text = body["message"] as? String ?? "?"
            let stack = body["stack"] as? String ?? ""
            Self.log.error("\(text, privacy: .public)\n\(stack, privacy: .public)")
        default:
            Self.log.debug("unknown message \(type, privacy: .public)")
        }
    }
}

/// The save panel's Format menu: choosing a format changes the name's extension.
final class FormatAccessory: NSObject {
    let view: NSView
    private(set) var format: ImageFormat
    private let popup = NSPopUpButton(frame: .zero, pullsDown: false)
    private weak var panel: NSSavePanel?

    init(panel: NSSavePanel, format: ImageFormat) {
        self.panel = panel
        self.format = format
        popup.addItems(withTitles: ImageFormat.allCases.map(\.label))
        popup.selectItem(at: ImageFormat.allCases.firstIndex(of: format) ?? 0)
        popup.setAccessibilityLabel("Format")
        let stack = NSStackView(views: [NSTextField(labelWithString: "Format:"), popup])
        stack.orientation = .horizontal
        stack.edgeInsets = NSEdgeInsets(top: 10, left: 20, bottom: 10, right: 20)
        view = stack
        super.init()
        popup.target = self
        popup.action = #selector(formatChanged)
    }

    /// The panel swaps the name's extension itself when the allowed type changes.
    @objc private func formatChanged() {
        format = ImageFormat.allCases[popup.indexOfSelectedItem]
        panel?.allowedContentTypes = [format.type]
    }
}
