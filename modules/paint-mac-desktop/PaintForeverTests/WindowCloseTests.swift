import AppKit
import Testing
@testable import PaintForever

/// Closing real windows of the app the tests run in. (SwiftUI evaluates a
/// closed window's view again a moment later, which once put its picture back
/// on the list, so every window ever closed came back at the next launch.)
@MainActor
struct WindowCloseTests {
    @Test func aWindowClosedByHandStaysClosedAtTheNextLaunch() async throws {
        let registry = WindowRegistry.shared
        try await until { registry.pictures.count == 1 }
        let first = registry.pictures

        let menu = try #require(NSApp.mainMenu?.items.first { $0.submenu?.title == "File" }?.submenu)
        menu.update()
        let before = Set(NSApp.windows.map(ObjectIdentifier.init))
        menu.performActionForItem(at: try #require(menu.items.firstIndex { $0.title == "New Window" }))
        try await until { registry.pictures.count == 2 }

        let window = try #require(NSApp.windows.first { !before.contains(ObjectIdentifier($0)) && $0.styleMask.contains(.titled) })
        window.performClose(nil)
        #expect(registry.pictures == first)
        try await Task.sleep(for: .seconds(2)) // SwiftUI looks at the closed window again
        #expect(registry.pictures == first)
        #expect(registry.shown == Set(first))
    }

    private func until(_ condition: () -> Bool) async throws {
        for _ in 0..<100 where !condition() { try await Task.sleep(for: .milliseconds(100)) }
        try #require(condition())
    }
}
