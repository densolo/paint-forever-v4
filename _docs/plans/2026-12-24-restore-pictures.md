# Reopening windows, recent files and closed pictures

## Prompt
The Mac app reopens every picture at launch, also those whose windows were
closed by hand. It should behave like other Mac apps: after a quit, a crash or
a restart, reopen only the windows that were still open. Consider a recent
list along with it: for the Mac a Recent menu, and for the web (next time)
something closer to Office's Restore, since most pictures are untitled:
thumbnails of the pictures of all tabs, to reopen one.

## 1. Reopen only the windows that were open (done)
`WindowRegistry` already meant to do this: a window closed by hand drops its
picture from `openPictures`. But the picture was added in
`PaintWindowContent.init`, and SwiftUI evaluates a closed window's view again
shortly after it closes, so the picture came back and the list only grew. Now
the window adds it once, when its web view is made (`PaintWebView.onOpen`).
`WindowCloseTests` closes a real window. Tests use a list of their own.

## 2. Open Recent, Mac only (proposed)
File > Open Recent with the files opened or saved, and Clear Menu, from
`NSDocumentController`'s recent documents. To check first: that a sandboxed
app without documents can still read those files after a relaunch; otherwise
keep security-scoped bookmarks ourselves.

## 3. Restore closed pictures, web and Mac (proposed)
Closed tabs' and windows' pictures already stay in IndexedDB for 7 days
(`SnapshotStore.cleanup`). One dialog in paint-web shows them for both:
- thumbnail, file name if any, size, and when it was last changed; newest
  first; blank pictures and those open elsewhere are left out;
- the thumbnail and the file name go into the manifest at save time, so the
  dialog needn't load whole pictures;
- choosing one opens it in a new tab (web) or window (Mac), or here if the
  current picture is blank; each can be deleted, and all at once;
- the web's File menu and the Mac's File menu get "Restore closed picture…";
- the privacy pages and Settings mention the file name and the list.

## Open questions
- Whether 2 and 3 are done together, or 3 first.
- Whether 7 days is long enough.
