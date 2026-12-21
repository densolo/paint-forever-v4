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
        PaintWebView(bridge: bridge) { WindowRegistry.shared.closed(pictureId) }
            .focusedSceneValue(\.desktopBridge, bridge)
            .navigationTitle(bridge.title)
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
