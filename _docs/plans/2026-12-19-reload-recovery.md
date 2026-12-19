# Undo history in the web layer, and reload recovery

## Prompt
Two connected changes:
1. **Move the undo history to the web side.** WASM keeps the live work: pixels, tools, the commit, and applying a change. The web side orchestrates: the undo and redo stacks, the memory budget, persistence.
2. **Recover the drawing after a reload.** Today a reload wipes WASM memory, and only the dev-only `CallLog` (every action since the tab opened, replayed from `sessionStorage`) brings the drawing back; production builds lose it. Instead, periodically save the document, skip the save when nothing changed, and save **deltas** so the whole undo history isn't copied every time. To restore, load the last save and replay only the calls recorded since. Keep each browser tab separate. Answer what interval is good, and whether the saves can cause freezes.

Also install Vitest, so the history logic that leaves Rust keeps unit tests.

Decided on 2026-12-19:
- recovery ships in production builds too;
- a tab's saved history is bounded by the same budget as memory (128 MiB);
- this is built now, before phase 3.

## Context
- `Document` (`paint-wasm/src/document.rs`) owns the `image` and `preview` layers and a `History` (`history.rs`). A commit blends the preview into the image and pushes a step holding the pixels it replaced. Undo and redo swap a step's pixels with the image and move the step between stacks.
- `CallLog` (`paint-web/src/canvas/callLog.ts`) records every action in `sessionStorage` and is replayed by `Engine.create`. It grows without limit and runs only in dev.
- The `Renderer` consumes `Document::take_dirty()` every frame, so persistence needs change tracking of its own.

## Part 1: history in the web layer

### Split
- **Rust keeps the pixel work:**
  - the commit (blend the preview into the image and capture the replaced pixels, together);
  - applying a patch (swap pixels into the image, return the pixels it replaced);
  - the tool lifecycle (a tool switch commits, an undo during a stroke cancels it), plus version and dirty tracking.
- **JS takes the bookkeeping:**
  - the undo and redo stacks, step ids and the memory budget;
  - persistence;
  - deciding when to undo or redo.

### Rust API (`Document`, exposed through `Editor`)
- Every commit pushes a `Patch { rect, pixels }` (the pixels `rect` held before) into an **outbox**. `take_patch()` hands them to JS one at a time. Every path that commits (end of a stroke, a tool switch, `settle`) goes through it.
- `settle()`: cancel a stroke in progress, and commit a tool's pending work. Its patch lands in the outbox.
- `apply_patch(rect, pixels) -> replaced pixels`: settles first, swaps the pixels into the image, marks damage, and returns what was there. It rejects a rect outside the image or a buffer of the wrong size.
- `in_gesture()`: lets JS avoid saving mid-stroke.
- For persistence:
  - `take_image_changes()`: the image area changed since the last call, by commits and by patches;
  - `write_image(rect, pixels)`: restores saved pixels without creating an undo step.
- `history.rs` and `undo` / `redo` / `can_undo` / `can_redo` are removed from Rust.

### JS (`canvas/history.ts`)
- `History`: the undo and redo stacks of `Step { id, x, y, w, h, pixels }` (pixels in a JS `Uint8Array`), and the byte budget. The oldest steps are dropped first, and the newest is always kept.
- `undo(apply)` / `redo(apply)` pop a step, call `apply(step)` (which runs `editor.apply_patch`), store the returned pixels in the step, and move it to the other stack.
- Change tracking for persistence: the ids of steps put (created or swapped) and deleted since the last save.
- `Engine.run` drains the outbox after every action into `History.push`. `Engine.undo` runs: `editor.settle()` → drain → `history.undo(...)`.

### Why
- **WASM memory stays small.** Linear memory can grow but never shrink, so large undo steps in Rust keep that memory for the page's lifetime. JS buffers are freed by the garbage collector.
- **Persistence is plain JS.** Steps are already JS buffers, so saving them needs no export step from WASM.
- **History policies change without rebuilding WASM:** budget, merging steps, a history panel later.

## Part 2: reload recovery

### Storage
- **Pixels go to IndexedDB, not `sessionStorage`.** `sessionStorage` is capped at about 5 MB per origin, holds only strings, and browsers count them as UTF-16: one 800 × 600 image is 1.9 MB raw and about 5 MB stored. IndexedDB stores `ArrayBuffer`s directly, has a large quota, and commits asynchronously. In Tauri it persists in the webview's data folder.
- **The call-log tail goes to `sessionStorage`:** the actions since the last save. Its writes are synchronous, so `pagehide` can flush them reliably, which an asynchronous IndexedDB transaction can't guarantee.

### What a save contains
- **Image tiles:** 256 × 256 (256 KB each; 12 for 800 × 600). A save writes only the tiles changed since the previous save. The first save writes them all.
- **History steps by id:** a save writes the steps put since the previous save and deletes the dropped ones. Undo and redo swap a step's pixels, so an undo rewrites that one step.
- **A manifest:** image size, tile size, the undo and redo stacks as id lists, the next step id, `seq` (the number of actions the save includes) and the save time.
- **One IndexedDB transaction** writes tiles, steps and manifest together, so a save lands completely or not at all.

### Tabs
- **Tab id.** Generated once, kept in `sessionStorage` (which survives a reload and is separate per tab), and keys all records. It is resolved once per page.
- **Duplicated tabs.** "Duplicate tab" copies `sessionStorage`, so two tabs could share an id. Each page holds a Web Lock named after its id. A page that can't get the lock is a duplicate: it takes a new id and copies the original's saved records, so a duplicated tab gets a copy of the drawing.
- **Old records.** At startup, records of other tab ids that are older than 7 days and whose lock isn't held are deleted. Not sooner, because reopening a closed tab (Cmd+Shift+T) restores its `sessionStorage`, and with it the tab id.

### Call-log tail (`callLog.ts`)
- Entries are `[seq, call]`. `Engine` numbers every action.
- After a save commits, the tail is trimmed up to the save's `seq`. A crash between the commit and the trim only leaves calls that the restore skips.
- It is bounded by about one save interval of actions, and it runs in production too.

### Restore (`Engine.create`)
1. Load the tab's manifest. If it exists and the size matches, write its tiles into the image (`write_image`) and restore the `History`.
2. Replay the tail entries with `seq` greater than the manifest's.
3. If the replay ends inside a stroke (the reload happened mid-stroke), cancel it.

### When to save (`autosaver.ts`)
- **1 s after the last change**, at most every 5 s during continuous editing, and right away when the page is hidden (`visibilitychange`).
- **Never during a stroke:** it would miss the preview, and the tail would start with stray `point` calls. A save that comes due mid-stroke waits for it to end.
- **Nothing changed** (no image area, no history change since the last save): no work.

### Freezes
- **What runs on the main thread:** copying the changed tiles out of WASM memory, and IndexedDB's structured clone of the values passed to `put`. Both are memory copies at several GB/s. Writing to disk is asynchronous and off the main thread.
- **Typical cost:** a stroke changes a few kilobytes, which is negligible. A full fill at 800 × 600 is about 2 MB, roughly 1 ms.
- **Large images:** a full change of a 4000 × 3000 image is 48 MB, about 10 to 30 ms. Saves wait for a quiet second between strokes, when a short pause isn't noticed. If measurements show a problem, the writes move to a Web Worker that receives the buffers as transferables.
- **Measure first:** each save's size and duration are logged in dev.

## Steps
1. Install Vitest; `pnpm test` runs it.
2. Rust: the outbox, `settle`, `apply_patch`, `in_gesture`, `take_image_changes`, `write_image`; remove `history.rs`. Tests: commits produce the right patches, `apply_patch` restores exact pixels and returns the inverse, `settle` commits pending work, invalid patches are rejected.
3. JS: `History` with Vitest tests (ordering, redo cleared by a new step, budget, change tracking, restore). `Engine` uses it.
4. JS persistence: tab identity, the IndexedDB store, the autosaver, the call-log tail. Vitest tests for the tile math and the tail.
5. Browser checks:
   - a reload restores the drawing and the undo history;
   - two tabs stay separate, and a duplicated tab gets a copy;
   - a reload mid-stroke drops only that stroke.
6. Update `_docs/design.md`, CLAUDE.md and the phase 2 plan.

## Outcome (2026-12-19)
Implemented as planned. Checks:
- Rust: 32 tests (patches, `apply_patch` inverse, `settle`, invalid patches, image-change tracking); clippy and rustfmt clean.
- Vitest: 33 tests. Unit tests for `History`, `CallLog` and tiles; integration tests running the `Engine` on the real WASM (`engine.test.ts`) and save → reload → restore through the `Autosaver` and the IndexedDB store, faked with `fake-indexeddb` (`persistence/recovery.test.ts`).
- Browser (dev server):
  - a reload after a save, and a reload right after an action (before the save), restore the drawing and both stacks;
  - a reload mid-stroke drops only that stroke;
  - a simulated duplicate tab gets a new id and a copy;
  - two tabs stay independent.

**Bug found and fixed while testing.** React's StrictMode creates two engines in dev, and both restored from the same loaded snapshot. `History.restore` kept the snapshot's `Step` objects, so the throwaway engine's replay swapped pixels inside them. The real engine then restored already-swapped steps, and its image no longer matched its history (undos had no visible effect). `History.restore` now copies the steps, and a Vitest test covers it.

## Open questions
- **Clearing a drawing.** There is no "New" command yet, so a tab's drawing persists until the tab is closed and its records expire. "New image" (phase 5) should clear the tab's records.
- **Worker.** Moving the IndexedDB writes to a Worker waits for measurements on large canvases.
