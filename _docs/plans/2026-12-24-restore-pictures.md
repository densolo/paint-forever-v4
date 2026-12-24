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

## 2. Open Recent, Mac only (done)
File > Open Recent with the files opened or saved, and Clear Menu, from
`NSDocumentController`'s recent documents (`RecentFiles`). Checked: the
sandboxed app can still read those files after a relaunch. It opens in the
current window like Open…, or brings the window already showing the file to
the front. A file from the Dock gets its own window (`OpenFiles`).

## 3. Restore closed pictures, web and Mac (done)
Closed tabs' and windows' pictures already stay in IndexedDB for 7 days
(`SnapshotStore.cleanup`). One dialog in paint-web shows them for both:
- thumbnail, file name if any, size, and when it was last changed; newest
  first; blank pictures and those open elsewhere are left out;
- thumbnails are made from the saved tiles while the dialog is open, one by
  one, so pictures closed before this feature show too and saving costs
  nothing more; the file name goes into the manifest;
- choosing one opens it in a new tab (web) or window (Mac); on the web in the
  same tab if nothing was done there yet. It is the same saved picture, not a
  copy (`#restore=<id>` makes the page take the closed tab's id), so its undo
  history comes back too; each can be deleted, and all at once;
- the web's File menu and the Mac's File menu get "Restore closed picture…";
- the privacy pages and Settings mention the file name and the list.

## 4. The Mac app asks when a window closes (done)
As in Preview, closing a window with unsaved drawing asks (`CloseGuard`):
Save, Delete (red; Discard Changes if the picture has a file), Cancel. Either
way the app's own copy is deleted, so Restore doesn't list it. Quitting, a
crash and a restart don't ask: the windows come back.
- "Unsaved" compares the newest undo step with the one the file includes
  (`CurrentFile.step`), so undoing back to the saved state counts as saved.
- Restore leaves out saved pictures without later changes, on the web too. (A
  browser doesn't tell whether its download was really kept.)
- Tests keep their pictures in memory (`TestMode`): they used to end up among
  the user's.

## Open questions
- Whether 7 days is long enough.
