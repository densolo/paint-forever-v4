# paint-web source folders

## Prompt
Rearrange the source code in `modules/paint-web`: move the tests into `__tests__` folders, and regroup the files in `src/canvas` and `src/components`, which hold too many, into subfolders.

## Approach
Moves (`git mv`) and import paths only; no code changes, so history follows the files.

- **Tests:** one `__tests__` folder inside each source folder, not one tree for all, so a test stays near its module. Vitest already matches `src/**/*.test.ts`.
- **`canvas/`:** `engine/`, `view/`, `pixels/`, next to the existing `persistence/`.
- **`components/`:** `ribbon/`, `workspace/`, `dialogs/`, `commands/`, `colors/`; the main window, the status bar and the modules several groups share stay at the top.
- **No `index.ts` re-exports:** imports name the file they need.
- **`App.css`** (second step): split into one file per part of the UI, next to its components; `App.css` only imports them, in a fixed order. Two rules that later ones already overrode are dropped, since the new order would have switched them on: 36 px buttons in Edit colors, and 4 px padding in the Shapes popup.

`CLAUDE.md` describes the folders.

## Testing
Type check, lint, Vitest, the production build and all Playwright tests. For the styles: the computed style of every element compared between the old and new builds at seven window widths, with every menu and dialog open.
