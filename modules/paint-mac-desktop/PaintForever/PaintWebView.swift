import AppKit
import SwiftUI
import UniformTypeIdentifiers
import WebKit

/// The window's content: the web app in a WKWebView.
struct PaintWebView: NSViewRepresentable {
    let bridge: DesktopBridge
    /// Called once, when the window's web view is made.
    var onOpen: @MainActor () -> Void = {}
    /// Called when the window closes (by hand or because the app quits).
    var onClose: @MainActor @Sendable () -> Void = {}

    func makeCoordinator() -> WebViewCoordinator { WebViewCoordinator() }

    func makeNSView(context: Context) -> WKWebView {
        onOpen()
        let webView = WebViewFactory.make(root: WebResource.bundledRoot, bridge: bridge)
        webView.navigationDelegate = context.coordinator
        webView.uiDelegate = context.coordinator
        context.coordinator.watchClose(of: webView, onClose)
        (webView as? WindowWebView)?.onWindow = { [bridge, coordinator = context.coordinator] window in
            coordinator.closeGuard = CloseGuard(window: window, bridge: bridge)
        }
        webView.load(URLRequest(url: WebResource.startURL))
        return webView
    }

    func updateNSView(_ webView: WKWebView, context: Context) {}
}

/// Tells when it is put into its window.
final class WindowWebView: WKWebView {
    var onWindow: ((NSWindow) -> Void)?

    override func viewDidMoveToWindow() {
        super.viewDidMoveToWindow()
        guard let window, let onWindow else { return }
        self.onWindow = nil
        // After SwiftUI has made itself the window's delegate.
        DispatchQueue.main.async { onWindow(window) }
    }
}

/// Builds the web view the window and the tests use.
enum WebViewFactory {
    static func make(root: URL?, bridge: DesktopBridge? = nil) -> WKWebView {
        let configuration = WKWebViewConfiguration()
        if let root {
            configuration.setURLSchemeHandler(AppSchemeHandler(root: root), forURLScheme: WebResource.scheme)
        }
        bridge?.install(in: configuration)
        configuration.websiteDataStore = TestMode.dataStore
        let webView = WindowWebView(frame: .zero, configuration: configuration)
        bridge?.webView = webView
        #if DEBUG
            // Safari > Develop > (this Mac) > Paint Forever.
            webView.isInspectable = true
        #endif
        return webView
    }
}

/// Keeps the web view on the bundled app: other links open in the browser,
/// downloads go through a save panel, file inputs (File > Open)
/// through an open panel.
final class WebViewCoordinator: NSObject, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
    /// The live site, for pages the app links to (help, privacy).
    static let site = URL(string: "https://paint-forever.dc8.app")!

    private var closeObserver: NSObjectProtocol?
    /// Asks before the window closes; the window holds its delegate weakly.
    var closeGuard: CloseGuard?

    /// Calls `onClose` once when the web view's window closes.
    func watchClose(of webView: WKWebView, _ onClose: @escaping @MainActor @Sendable () -> Void) {
        closeObserver = NotificationCenter.default.addObserver(
            forName: NSWindow.willCloseNotification, object: nil, queue: .main
        ) { [weak self, weak webView] note in
            let closing = (note.object as AnyObject?).map(ObjectIdentifier.init)
            MainActor.assumeIsolated {
                guard let self, let window = webView?.window, closing == ObjectIdentifier(window) else { return }
                if let observer = self.closeObserver { NotificationCenter.default.removeObserver(observer) }
                self.closeObserver = nil
                onClose()
                Self.release(webView)
            }
        }
    }

    /// SwiftUI keeps a closed window's web view, and its page would go on
    /// running and holding its picture, which Restore Closed Picture then
    /// couldn't list. So the page is unloaded, after the time it needs to
    /// save what was drawn last (1 s after a change).
    private static func release(_ webView: WKWebView?) {
        Task { @MainActor in
            try? await Task.sleep(for: .seconds(2))
            guard let webView, webView.window?.isVisible != true else { return }
            webView.load(URLRequest(url: URL(string: "about:blank")!))
        }
    }

    func webView(
        _ webView: WKWebView,
        decidePolicyFor action: WKNavigationAction,
        preferences: WKWebpagePreferences
    ) async -> (WKNavigationActionPolicy, WKWebpagePreferences) {
        if action.shouldPerformDownload { return (.download, preferences) }
        guard let url = action.request.url else { return (.cancel, preferences) }
        if url.scheme == WebResource.scheme {
            // Only the editor itself is shown in the window; its other pages
            // (help, privacy) open on the site in the browser.
            let path = url.path(percentEncoded: false)
            if action.targetFrame?.isMainFrame == false || path == "/" || path == "/index.html" {
                return (.allow, preferences)
            }
            NSWorkspace.shared.open(Self.siteURL(for: url))
            return (.cancel, preferences)
        }
        if url.scheme == "blob" || url.scheme == "data" || url.scheme == "about" {
            return (.allow, preferences)
        }
        NSWorkspace.shared.open(url)
        return (.cancel, preferences)
    }

    func webView(
        _ webView: WKWebView,
        decidePolicyFor response: WKNavigationResponse
    ) async -> WKNavigationResponsePolicy {
        response.canShowMIMEType ? .allow : .download
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }

    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) {
        download.delegate = self
    }

    /// `target=_blank` links: open in the browser, never a second web view.
    func webView(
        _ webView: WKWebView,
        createWebViewWith configuration: WKWebViewConfiguration,
        for action: WKNavigationAction,
        windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
        if let url = action.request.url {
            NSWorkspace.shared.open(url.scheme == WebResource.scheme ? Self.siteURL(for: url) : url)
        }
        return nil
    }

    /// `<input type="file">` (File > Open, paste from file).
    // The page's alert() and confirm() (error messages; File > New Picture
    // asks before discarding a drawing). Without these WebKit answers
    // confirm() with false and drops alert().

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo) async {
        _ = await Self.ask(message, buttons: ["OK"], in: webView.window)
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo) async -> Bool {
        await Self.ask(message, buttons: ["OK", "Cancel"], in: webView.window) == .alertFirstButtonReturn
    }

    /// Shows a message as a sheet on the window (or a dialog without one).
    static func ask(_ message: String, buttons: [String], in window: NSWindow?) async -> NSApplication.ModalResponse {
        let alert = NSAlert()
        alert.messageText = message
        for title in buttons { alert.addButton(withTitle: title) }
        guard let window else { return alert.runModal() }
        return await alert.beginSheetModal(for: window)
    }

    func webView(
        _ webView: WKWebView,
        runOpenPanelWith parameters: WKOpenPanelParameters,
        initiatedByFrame frame: WKFrameInfo
    ) async -> [URL]? {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.canChooseDirectories = false
        panel.allowedContentTypes = [.image]
        return await panel.begin() == .OK ? panel.urls : nil
    }

    func download(
        _ download: WKDownload,
        decideDestinationUsing response: URLResponse,
        suggestedFilename: String
    ) async -> URL? {
        let panel = NSSavePanel()
        panel.nameFieldStringValue = suggestedFilename
        panel.canCreateDirectories = true
        guard await panel.begin() == .OK, let url = panel.url else { return nil }
        // WebKit won't overwrite; the panel already asked the user.
        try? FileManager.default.removeItem(at: url)
        return url
    }

    static func siteURL(for url: URL) -> URL {
        var components = URLComponents(url: url, resolvingAgainstBaseURL: false)
        components?.scheme = site.scheme
        components?.host = site.host
        return components?.url ?? site
    }
}
