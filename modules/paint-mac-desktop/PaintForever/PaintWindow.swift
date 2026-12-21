import SwiftUI

/// One window: one picture, named by `pictureId`, which macOS stores with the
/// window and gives back when it reopens it.
struct PaintWindow: View {
    @Binding var pictureId: String?
    @Environment(\.openWindow) private var openWindow

    var body: some View {
        Group {
            if let pictureId {
                PaintWindowContent(pictureId: pictureId)
            } else {
                // Opened without a picture (at launch): take the ones no
                // window shows yet, one window each.
                Color(nsColor: .windowBackgroundColor).onAppear {
                    let (picture, others) = WindowRegistry.shared.claim()
                    pictureId = picture
                    for other in others { openWindow(id: PaintForeverApp.windowId, value: other) }
                }
            }
        }
        .frame(minWidth: 800, minHeight: 560)
    }
}

private struct PaintWindowContent: View {
    let pictureId: String
    @State private var bridge: DesktopBridge

    init(pictureId: String) {
        self.pictureId = pictureId
        WindowRegistry.shared.show(pictureId)
        _bridge = State(initialValue: DesktopBridge(windowId: pictureId, keep: WindowRegistry.shared.pictures))
    }

    var body: some View {
        ZStack {
            PaintWebView(bridge: bridge) { WindowRegistry.shared.closed(pictureId) }
            if !bridge.isReady {
                LoadingView().transition(.opacity)
            }
        }
        .animation(.easeOut(duration: 0.2), value: bridge.isReady)
        .focusedSceneValue(\.desktopBridge, bridge)
        .navigationTitle(bridge.title)
    }
}

/// Covers the web view until the editor is ready: starting WebKit's processes
/// and compiling the scripts takes a second or two on a cold launch, and the
/// web view is blank white until then.
struct LoadingView: View {
    @State private var visible = false

    var body: some View {
        ZStack {
            // The page's own background (--panel in paint-web's index.css).
            Color(red: 0xF5 / 255, green: 0xF6 / 255, blue: 0xF7 / 255)
            VStack(spacing: 14) {
                Image(nsImage: NSApp.applicationIconImage)
                    .resizable()
                    .frame(width: 96, height: 96)
                ProgressView()
                    .controlSize(.small)
                    .opacity(visible ? 1 : 0)
            }
        }
        // The spinner waits a moment, so quick loads don't flash it.
        .task {
            try? await Task.sleep(for: .milliseconds(400))
            withAnimation { visible = true }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Loading Paint Forever")
    }
}

/// The focused window's bridge, for the menu bar.
struct DesktopBridgeKey: FocusedValueKey {
    typealias Value = DesktopBridge
}

extension FocusedValues {
    var desktopBridge: DesktopBridge? {
        get { self[DesktopBridgeKey.self] }
        set { self[DesktopBridgeKey.self] = newValue }
    }
}
