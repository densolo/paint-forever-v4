import Foundation
import Testing
@testable import PaintForever

/// The app's list of pictures to reopen (`WindowRegistry`), on a private
/// defaults domain.
@MainActor
struct WindowRegistryTests {
    let defaults: UserDefaults
    let registry: WindowRegistry

    init() {
        let suite = "paintforever-tests-\(UUID().uuidString)"
        defaults = UserDefaults(suiteName: suite)!
        defaults.removePersistentDomain(forName: suite)
        registry = WindowRegistry(defaults: defaults)
    }

    @Test func firstLaunchStartsANewPicture() {
        let (picture, others) = registry.claim()
        #expect(!picture.isEmpty)
        #expect(others.isEmpty)
    }

    @Test func shownPicturesAreKept() {
        registry.show("a")
        registry.show("b")
        registry.show("a")
        #expect(registry.pictures == ["a", "b"])
        // A later run of the app sees them.
        #expect(WindowRegistry(defaults: defaults).pictures == ["a", "b"])
    }

    @Test func aWindowWithoutAPictureTakesTheOnesNobodyShows() {
        registry.show("a")
        registry.show("b")
        registry.show("c")
        let relaunched = WindowRegistry(defaults: defaults)
        relaunched.show("b") // macOS restored b's window itself
        let (picture, others) = relaunched.claim()
        #expect(picture == "a")
        #expect(others == ["c"])
    }

    @Test func whenEveryPictureIsShownANewOneStarts() {
        registry.show("a")
        let (picture, others) = registry.claim()
        #expect(picture != "a")
        #expect(others.isEmpty)
    }

    @Test func closingAWindowForgetsItsPicture() {
        registry.show("a")
        registry.show("b")
        registry.closed("a")
        #expect(registry.pictures == ["b"])
        #expect(!registry.shown.contains("a"))
    }

    @Test func quittingKeepsEveryPicture() {
        registry.show("a")
        registry.show("b")
        registry.isTerminating = true
        registry.closed("a")
        registry.closed("b")
        #expect(registry.pictures == ["a", "b"])
    }
}
