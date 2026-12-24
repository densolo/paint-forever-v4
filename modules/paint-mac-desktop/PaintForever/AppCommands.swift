import AppKit
import SwiftUI

/// The menu bar: the web app's File menu, edit commands, Image and View
/// commands, and Help, as native menus. Each item runs a web command in the
/// focused window, through its `DesktopBridge`. Keyboard shortcuts reach the
/// page first; it handles the ones it knows (and the menu item then doesn't
/// fire), the rest arrive here.
struct AppCommands: Commands {
    @FocusedValue(\.desktopBridge) private var bridge
    @Environment(\.openWindow) private var openWindow

    private func run(_ command: String) {
        guard let bridge else { return }
        Task { await bridge.run(command) }
    }

    /// In this window, like Open…; in one of its own if none is open.
    private func openRecent(_ url: URL) {
        if OpenFiles.showWindow(of: url) { return }
        if let bridge { Task { await bridge.open(url) } } else { OpenFiles.shared.open([url]) }
    }

    private var noWindow: Bool { bridge == nil }

    var body: some Commands {
        CommandGroup(replacing: .newItem) {
            Button("New Window") {
                if OpenFiles.shared.openWindow == nil {
                    // The first one: without a picture, it takes those that were open last time.
                    openWindow(id: PaintForeverApp.windowId)
                } else {
                    openWindow(id: PaintForeverApp.windowId, value: UUID().uuidString)
                }
            }
                .keyboardShortcut("n")
            Button("New Picture") { run("newPicture") }
                .disabled(noWindow)
            Button("Open…") { Task { await bridge?.open() } }
                .keyboardShortcut("o")
                .disabled(noWindow)
            Menu("Open Recent") {
                ForEach(RecentFiles.shared.urls, id: \.self) { url in
                    Button(RecentFiles.shared.title(of: url)) { openRecent(url) }
                }
                Divider()
                Button("Clear Menu") { RecentFiles.shared.clear() }
                    .disabled(RecentFiles.shared.urls.isEmpty)
            }
            Button("Restore Closed Picture…") { run("restorePicture") }
                .disabled(noWindow)
        }
        CommandGroup(replacing: .saveItem) {
            Button("Save") { Task { await bridge?.save(asNew: false) } }
                .keyboardShortcut("s")
                .disabled(noWindow)
            Button("Save As…") { Task { await bridge?.save(asNew: true) } }
                .keyboardShortcut("s", modifiers: [.command, .shift])
                .disabled(noWindow)
        }
        CommandGroup(replacing: .undoRedo) {
            Button("Undo") { run("undo") }
                .keyboardShortcut("z")
                .disabled(!(bridge?.canUndo ?? false))
            Button("Redo") { run("redo") }
                .keyboardShortcut("z", modifiers: [.command, .shift])
                .disabled(!(bridge?.canRedo ?? false))
        }
        CommandGroup(replacing: .pasteboard) {
            Button("Cut") { Task { await bridge?.cut() } }
                .keyboardShortcut("x")
            Button("Copy") { Task { await bridge?.copy() } }
                .keyboardShortcut("c")
            Button("Paste") { Task { await bridge?.paste() } }
                .keyboardShortcut("v")
            // No shortcut: a bare Delete key equivalent would take Backspace
            // from the text box; the page handles the Delete key itself.
            Button("Delete") { run("delete") }
            Divider()
            Button("Select All") { run("selectAll") }
                .keyboardShortcut("a")
        }
        CommandMenu("Image") {
            Button("Crop") { run("crop") }
                .keyboardShortcut("x", modifiers: [.command, .shift])
                .disabled(!(bridge?.hasSelection ?? false))
            Button("Resize and Skew…") { run("resize") }
            Divider()
            Button("Rotate Right 90°") { run("rotate-right") }
            Button("Rotate Left 90°") { run("rotate-left") }
            Button("Rotate 180°") { run("rotate-180") }
            Button("Flip Vertical") { run("flip-vertical") }
            Button("Flip Horizontal") { run("flip-horizontal") }
        }
        CommandGroup(before: .toolbar) {
            Button("Zoom In") { run("zoomIn") }
                .keyboardShortcut("+")
            Button("Zoom Out") { run("zoomOut") }
                .keyboardShortcut("-")
            Divider()
            Button("Rulers") { run("rulers") }
                .keyboardShortcut("r")
            Button("Gridlines") { run("gridlines") }
                .keyboardShortcut("g")
            Button("Status Bar") { run("statusBar") }
            Divider()
        }
        CommandGroup(replacing: .help) {
            Button("Paint Forever Help") { NSWorkspace.shared.open(WebViewCoordinator.site.appending(path: "help")) }
            Button("Privacy Policy") { NSWorkspace.shared.open(WebViewCoordinator.site.appending(path: "privacy")) }
        }
    }
}
