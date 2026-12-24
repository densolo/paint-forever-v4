import Foundation
import Testing
@testable import PaintForever

@MainActor
struct RecentFilesTests {
    @Test func theLatestComesFirstAndOnlyOnce() {
        let recent = RecentFiles(controller: nil)
        let a = URL(filePath: "/tmp/a.png"), b = URL(filePath: "/tmp/b.png")
        for url in [a, b, a] { recent.add(url) }
        #expect(recent.urls == [a, b])
        for n in 0..<20 { recent.add(URL(filePath: "/tmp/\(n).png")) }
        #expect(recent.urls.count == 10)
        recent.clear()
        #expect(recent.urls.isEmpty)
    }

    @Test func filesOfTheSameNameShowTheirFolder() {
        let recent = RecentFiles(controller: nil)
        let one = URL(filePath: "/tmp/one/cat.png"), two = URL(filePath: "/tmp/two/cat.png"), dog = URL(filePath: "/tmp/one/dog.png")
        for url in [one, two, dog] { recent.add(url) }
        #expect(recent.urls.map(recent.title) == ["dog.png", "cat.png — two", "cat.png — one"])
    }

    @Test func testsNeverTouchTheUsersList() {
        #expect(TestMode.isOn)
    }
}
