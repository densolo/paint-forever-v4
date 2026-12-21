import AppKit
import SwiftUI

/// The menu bar: the web app's File menu, edit commands, Image and View
/// commands, and Help, as native menus. Each item runs a web command through
/// `DesktopBridge`. Keyboard shortcuts reach the page first; it handles the ones
/// it knows (and the menu item then doesn't fire), the rest arrive here.
struct AppCommands: Commands {
    let bridge: DesktopBridge

    private func run(_ command: String) {
        Task { await bridge.run(command) }
    }

    var body: some Commands {
        CommandGroup(replacing: .newItem) {
            Button("New") { run("new") }
                .keyboardShortcut("n")
            Button("Open…") { run("open") }
                .keyboardShortcut("o")
        }
        CommandGroup(replacing: .saveItem) {
            Button("Save as PNG…") { run("save") }
                .keyboardShortcut("s")
        }
        CommandGroup(replacing: .undoRedo) {
            Button("Undo") { run("undo") }
                .keyboardShortcut("z")
                .disabled(!bridge.canUndo)
            Button("Redo") { run("redo") }
                .keyboardShortcut("z", modifiers: [.command, .shift])
                .disabled(!bridge.canRedo)
        }
        CommandGroup(replacing: .pasteboard) {
            Button("Cut") { Task { await bridge.cut() } }
                .keyboardShortcut("x")
            Button("Copy") { Task { await bridge.copy() } }
                .keyboardShortcut("c")
            Button("Paste") { Task { await bridge.paste() } }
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
                .disabled(!bridge.hasSelection)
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
