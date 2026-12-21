import Foundation
import UniformTypeIdentifiers

/// Maps `app://paint/<path>` requests to files of the bundled web app
/// (`Resources/web`, a copy of `modules/paint-web/dist`). Pure, so it is unit
/// tested without a web view, and `nonisolated`: it holds no UI state.
nonisolated enum WebResource {
    static let scheme = "app"
    static let host = "paint"
    /// The page the window opens.
    static let startURL = URL(string: "\(scheme)://\(host)/index.html")!

    enum Resolution: Equatable {
        case file(URL, mimeType: String)
        case notFound
    }

    /// The bundled web app inside the app's resources.
    static var bundledRoot: URL? {
        Bundle.main.resourceURL?.appendingPathComponent("web", isDirectory: true)
    }

    /// Resolves a request URL to a file under `root`, never outside it.
    /// `/` serves `index.html`; an extensionless path falls back to `<path>.html`,
    /// as Cloudflare serves the site's clean URLs (`/help`, `/privacy`).
    static func resolve(_ url: URL?, root: URL) -> Resolution {
        guard let url, url.scheme == scheme, url.host == host else { return .notFound }
        var path = url.path(percentEncoded: false)
        if path.isEmpty || path == "/" { path = "/index.html" }
        let rootPath = root.standardizedFileURL.path
        var candidates = [path]
        if (path as NSString).pathExtension.isEmpty { candidates.append(path + ".html") }
        for candidate in candidates {
            let file = root.appendingPathComponent(String(candidate.dropFirst())).standardizedFileURL
            guard file.path.hasPrefix(rootPath + "/") else { return .notFound }
            var isDirectory: ObjCBool = false
            if FileManager.default.fileExists(atPath: file.path, isDirectory: &isDirectory), !isDirectory.boolValue {
                return .file(file, mimeType: mimeType(forExtension: file.pathExtension))
            }
        }
        return .notFound
    }

    /// The Content-Type for a file extension. WebAssembly must be
    /// `application/wasm`, or `WebAssembly.instantiateStreaming` refuses it.
    static func mimeType(forExtension ext: String) -> String {
        switch ext.lowercased() {
        case "html": "text/html; charset=utf-8"
        case "js", "mjs": "text/javascript; charset=utf-8"
        case "css": "text/css; charset=utf-8"
        case "wasm": "application/wasm"
        case "json": "application/json"
        case "webmanifest": "application/manifest+json"
        case "svg": "image/svg+xml"
        case "md", "txt": "text/plain; charset=utf-8"
        default: UTType(filenameExtension: ext)?.preferredMIMEType ?? "application/octet-stream"
        }
    }
}
