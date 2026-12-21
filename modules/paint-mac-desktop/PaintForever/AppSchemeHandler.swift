import WebKit

/// Serves the bundled web app to the web view at `app://paint/`. WebAssembly
/// can't be loaded from `file://`, and a scheme of our own keeps one stable
/// origin for IndexedDB and sessionStorage across launches.
final class AppSchemeHandler: NSObject, WKURLSchemeHandler {
    let root: URL

    init(root: URL) {
        self.root = root
    }

    func webView(_ webView: WKWebView, start task: any WKURLSchemeTask) {
        let url = task.request.url ?? WebResource.startURL
        switch WebResource.resolve(url, root: root) {
        case let .file(file, mimeType):
            do {
                let data = try Data(contentsOf: file)
                task.didReceive(Self.response(url, status: 200, mimeType: mimeType, length: data.count))
                task.didReceive(data)
                task.didFinish()
            } catch {
                task.didFailWithError(error)
            }
        case .notFound:
            let body = Data("Not found".utf8)
            task.didReceive(Self.response(url, status: 404, mimeType: "text/plain; charset=utf-8", length: body.count))
            task.didReceive(body)
            task.didFinish()
        }
    }

    func webView(_ webView: WKWebView, stop task: any WKURLSchemeTask) {
        // Every request is answered synchronously in start; nothing to cancel.
    }

    private static func response(_ url: URL, status: Int, mimeType: String, length: Int) -> HTTPURLResponse {
        HTTPURLResponse(
            url: url,
            statusCode: status,
            httpVersion: "HTTP/1.1",
            headerFields: [
                "Content-Type": mimeType,
                "Content-Length": String(length),
                "Cache-Control": "no-cache",
            ]
        )!
    }
}
