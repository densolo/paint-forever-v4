import XCTest

/// The app as a user starts it: a window showing the web app's ribbon.
final class LaunchTests: XCTestCase {
    override func setUpWithError() throws {
        continueAfterFailure = false
    }

    @MainActor
    func testLaunchShowsTheEditor() throws {
        let app = XCUIApplication()
        // A clean start: no windows restored, no pictures listed from earlier runs.
        app.launchArguments = ["-ApplePersistenceIgnoreState", "YES", "-pictureList", "ui-tests-\(UUID().uuidString)"]
        app.launch()
        XCTAssertTrue(app.windows["Paint Forever"].waitForExistence(timeout: 10))
        let webView = app.webViews.firstMatch
        XCTAssertTrue(webView.waitForExistence(timeout: 10))
        // The ribbon is web content. Tool buttons are toggles (aria-pressed),
        // which macOS accessibility reports as checkboxes; Pencil starts selected.
        let pencil = webView.checkBoxes["Pencil"]
        XCTAssertTrue(pencil.waitForExistence(timeout: 30))
        XCTAssertEqual(pencil.value as? Int, 1)
        XCTAssertTrue(webView.buttons["Paste"].exists)
        // The web version's File menu and Help link are hidden: the menu bar has them.
        XCTAssertFalse(webView.buttons["File"].exists)
        XCTAssertFalse(webView.links["Help"].exists)
        XCTAssertTrue(app.menuBars.menuBarItems["File"].exists)
        XCTAssertTrue(app.menuBars.menuBarItems["Image"].exists)
        XCTAssertTrue(app.menuBars.menuBarItems["Help"].exists)
        // Clicking another tool selects it.
        webView.checkBoxes["Eraser"].click()
        XCTAssertEqual(webView.checkBoxes["Eraser"].value as? Int, 1)
        XCTAssertEqual(pencil.value as? Int, 0)
        // ⌘N opens a second window with its own picture (the page leaves ⌘N to the menu).
        XCTAssertEqual(app.windows.count, 1)
        app.typeKey("n", modifierFlags: .command)
        let second = app.windows.element(boundBy: 1)
        XCTAssertTrue(second.waitForExistence(timeout: 10))
        XCTAssertEqual(app.windows.count, 2)
        XCTAssertTrue(second.webViews.firstMatch.checkBoxes["Pencil"].waitForExistence(timeout: 30))
    }

    /// File > New Picture asks before discarding a drawing (the page's
    /// confirm(), shown as a sheet) and keeps it on Cancel.
    @MainActor
    func testNewPictureAsksBeforeDiscardingADrawing() throws {
        let app = XCUIApplication()
        app.launchArguments = ["-ApplePersistenceIgnoreState", "YES", "-pictureList", "ui-tests-\(UUID().uuidString)"]
        app.launch()
        let webView = app.webViews.firstMatch
        XCTAssertTrue(webView.checkBoxes["Pencil"].waitForExistence(timeout: 30))
        let undo = app.menuBars.menuBarItems["Edit"].menuItems["Undo"]

        // Draw a stroke on the canvas with the Pencil.
        let start = webView.coordinate(withNormalizedOffset: CGVector(dx: 0.2, dy: 0.45))
        start.press(forDuration: 0.1, thenDragTo: webView.coordinate(withNormalizedOffset: CGVector(dx: 0.35, dy: 0.55)))
        XCTAssertTrue(undo.isEnabled)

        app.menuBars.menuBarItems["File"].menuItems["New Picture"].click()
        let sheet = app.sheets.firstMatch
        XCTAssertTrue(sheet.waitForExistence(timeout: 5))
        XCTAssertTrue(sheet.staticTexts["Discard the current picture and start a new one?"].exists)
        sheet.buttons["Cancel"].click()
        XCTAssertTrue(undo.isEnabled, "Cancel keeps the drawing")

        app.menuBars.menuBarItems["File"].menuItems["New Picture"].click()
        XCTAssertTrue(sheet.waitForExistence(timeout: 5))
        sheet.buttons["OK"].click()
        let cleared = NSPredicate(format: "isEnabled == false")
        expectation(for: cleared, evaluatedWith: undo)
        waitForExpectations(timeout: 5)
    }
}
