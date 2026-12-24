import Foundation
import WebKit

/// Tests run the real app: they get storage of their own, so the pictures they
/// draw never mix with the user's.
enum TestMode {
    /// The list of open pictures for a UI test (`-pictureList <name>`).
    static let pictureList = UserDefaults.standard.string(forKey: "pictureList")
    /// Unit and integration tests, running inside the app.
    static let isHosted = ProcessInfo.processInfo.environment["XCTestConfigurationFilePath"] != nil

    static var isOn: Bool { isHosted || pictureList != nil }

    /// Where the pages keep the pictures. The app's persistent store:
    /// IndexedDB survives quitting. In tests, one in memory for all windows.
    static let dataStore: WKWebsiteDataStore = isOn ? .nonPersistent() : .default()
}
