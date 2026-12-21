import Foundation
import Testing
@testable import PaintForever

/// `WebResource.resolve` against a small fake web root.
struct WebResourceTests {
    let root: URL

    init() throws {
        root = FileManager.default.temporaryDirectory
            .appendingPathComponent("web-\(UUID().uuidString)", isDirectory: true)
        let files = ["index.html", "help.html", "assets/index-abc.js", "assets/core.wasm", "manifest.webmanifest"]
        for file in files {
            let url = root.appendingPathComponent(file)
            try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
            try Data(file.utf8).write(to: url)
        }
        // A file next to the root, which no request may reach.
        try Data("secret".utf8).write(to: root.deletingLastPathComponent().appendingPathComponent("outside.txt"))
    }

    func resolve(_ string: String) -> WebResource.Resolution {
        WebResource.resolve(URL(string: string), root: root)
    }

    func file(_ path: String) -> URL {
        root.appendingPathComponent(path).standardizedFileURL
    }

    @Test func rootServesIndex() {
        #expect(resolve("app://paint/") == .file(file("index.html"), mimeType: "text/html; charset=utf-8"))
        #expect(resolve("app://paint") == .file(file("index.html"), mimeType: "text/html; charset=utf-8"))
    }

    @Test func assetsGetTheirTypes() {
        #expect(resolve("app://paint/assets/core.wasm") == .file(file("assets/core.wasm"), mimeType: "application/wasm"))
        #expect(resolve("app://paint/assets/index-abc.js") == .file(file("assets/index-abc.js"), mimeType: "text/javascript; charset=utf-8"))
        #expect(resolve("app://paint/manifest.webmanifest") == .file(file("manifest.webmanifest"), mimeType: "application/manifest+json"))
    }

    @Test func queryAndFragmentAreIgnored() {
        #expect(resolve("app://paint/index.html?shell=mac#x") == .file(file("index.html"), mimeType: "text/html; charset=utf-8"))
    }

    @Test func cleanURLsFallBackToHTML() {
        #expect(resolve("app://paint/help") == .file(file("help.html"), mimeType: "text/html; charset=utf-8"))
    }

    @Test func missingFilesAndFoldersAreNotFound() {
        #expect(resolve("app://paint/nope.js") == .notFound)
        #expect(resolve("app://paint/assets") == .notFound)
        #expect(resolve("app://paint/assets/") == .notFound)
    }

    @Test func nothingOutsideTheRoot() {
        #expect(resolve("app://paint/../outside.txt") == .notFound)
        #expect(resolve("app://paint/%2E%2E/outside.txt") == .notFound)
        #expect(resolve("app://paint/assets/../../outside.txt") == .notFound)
    }

    @Test func otherSchemesAndHostsAreNotFound() {
        #expect(resolve("app://other/index.html") == .notFound)
        #expect(resolve("https://paint/index.html") == .notFound)
        #expect(WebResource.resolve(nil, root: root) == .notFound)
    }

    @Test func unknownExtensionsGetAGenericType() {
        #expect(WebResource.mimeType(forExtension: "png") == "image/png")
        #expect(WebResource.mimeType(forExtension: "zzz") == "application/octet-stream")
    }
}
