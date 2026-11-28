# Group sortable: report (I15 drag by handle, V3 folders)

Files (all in `admin/src/proto/sortable/`): `useSortableList.js` (composables `useSortableList`, `useSortableTree`, pure helpers), `SortList.vue`, `PhotoGrid.vue`, `FolderTree.vue`, `Page.vue`, `sortable.css`, `sortable.test.js`. The draft file named in the brief did not exist; written from scratch. No shared file touched, no packages added. PrimeVue components are not used here, only PrimeIcons `pi-bars` / `pi-folder` (the composable is framework-free).

Results: `make lint-admin` green (eslint, check:i18n 0 errors). `make test-admin` green (93 files, 771 tests, all sortable tests included, no foreign red tests).

## Requirement -> result -> proof (tests in `sortable.test.js`, jsdom, rects stubbed because jsdom has no layout)

| Requirement | Result | Proof (test name) |
|---|---|---|
| Handle is `<i class="pi pi-bars">` in a focusable button with aria-label, `touch-action:none`, no HTML5 `draggable` | yes | "handle markup" |
| Mouse drag moves item, live preview while dragging, commit only on release | yes | "pointer drag, pointerType mouse: moves the first item below the third" |
| Finger (pointerType touch) and pen behave the same | yes | same test, `describe.each` mouse/touch/pen |
| Grid in two dimensions (photos) | yes | "moves an item in the photo grid in two dimensions" |
| Right mouse button ignored; other pointer id ignored; release without move = no change | yes | "pointer edge cases" (3 tests) |
| pointercancel restores order | yes | "pointercancel restores the order" |
| Escape during drag restores order, announces, later release commits nothing | yes | "Escape during a drag restores..." |
| Keyboard on handle: Up/Down one position, Home/End | yes | "keyboard on the handle" (Arrow, Home/End, edges, focus kept) |
| aria-live announcement of new place ("Sec b moved to position 3 of 5") | yes | keyboard and pointer tests assert `[aria-live]` text |
| Escape after keyboard moves restores order from before the first move | yes (extra, not required) | "Escape after keyboard moves..." |
| Unrelated keys (Tab) not swallowed | yes | "unrelated keys are not swallowed" |
| Autoscroll near container edge (down, up, keeps scrolling while held, stops on release) | yes (logic); feel in real browser unchecked | "autoscroll" (3 tests) |
| Tree: before / inside / after by zone of the row (quarters), result `{ id, parentId, position }` for `PATCH` | yes | "folder tree (V3)" tests 1-3, "tree helpers" |
| Tree: drop line visible for before/after, outline for inside | yes in DOM | tests 2, 3 (class `before`/`after`/`inside`); look in browser |
| Tree: cannot drop a folder into its own subtree | yes | "does not allow dropping a folder into its own child" |
| Tree keyboard: Up/Down/Home/End among siblings, Right indent, Left outdent, Escape restores | yes | "keyboard: ArrowDown swaps...", "Home in a sub-folder" |
| Visual look, touch scrolling vs drag on a real phone, contrast, 375/320 layout | not testable in jsdom | see "Browser" below |

## Findings and decisions to propose

1. **Adopt the composable as designed** (pointer events plus window listeners during a session). Proposal for 13.3 I15: file `src/components/ui/useSortableList.js` exports `useSortableList` (flat/grid lists: photos, sections, repeater blocks, collection grid) and `useSortableTree` (folders, V3, structure with nesting). Components pass `items`/`tree`, `onChange`, optional `scrollEl`, `labelOf`, and bind `handleProps(item)` on the handle button; `setItemRef(key)` on each row.
2. **Bug found and fixed while testing:** hit-testing after a move reads DOM rects, but the DOM re-renders a tick later. Autoscroll calling the hit test synchronously swapped the item back. Rule: the first autoscroll step only scrolls, later steps run from rAF (after Vue flush). Keep this in the real implementation.
3. **Ordering strategy:** live reorder of a draft array with the order committed on release (`onChange` called once). For `CollectionList` this means one request per drop, not per hover.
4. **Keyboard model:** every arrow press commits immediately (spec text), Escape on the handle undoes all presses since focus/first press; blur ends the undo window. Spec says only drag is cancelled by Escape; this extra is cheap, accept or drop.
5. **Tree zones:** quarters top/middle/bottom; a node that cannot hold children (`canNest` option) uses halves. Tree keyboard adds indent/outdent (ArrowRight/Left), which is outside the spec and needed because pointer can nest and keyboard must be able to too.
6. **Handle size** is 44x44 to satisfy the touch-target rule; in `PhotosField` that makes the row taller than the old small buttons. Check against rule 5.1 (compactness) in the browser; can drop to 32px visual with 44px hit area via padding.
7. **Not covered:** drag between different lists, dragging a row that is partly scrolled out inside a page that itself scrolls (window scroll while dragging is not handled; only the given `scrollEl`), `PATCH` plumbing, undo toast. Text selection/scroll interplay on iOS relies on `touch-action:none` on the handle only; the row body still scrolls the page, which is intended.
8. **Open question for Opus:** the live message wording is English here; in the real code it must come from `src/i18n/*` catalogs (`messages` option exists for that).

## Browser (`#/__proto/sortable`)

Widths 375 and 320 first, then 1024. Actions:
1. Photos grid: drag a handle with the mouse across rows and columns; the dragged tile dims, others shift live. Repeat on a phone/touch emulation: the page must not scroll while dragging a handle, but must scroll when swiping on the tile body.
2. Sections list (12 rows, scroll box 220px): drag a handle to the bottom edge and hold; the box autoscrolls and keeps moving the item. Same at top.
3. Press Escape mid-drag: order snaps back. Release outside any row: item lands nearest.
4. Folder tree: hover over top quarter (line above), middle (outline), bottom quarter (line below); drop. Try dropping Events onto its own child: no indicator. The log line under each demo shows the committed order or move `{id,parentId,position}`.
5. Tab to a handle (focus ring visible), arrows/Home/End; Escape undoes. A screen reader (or the DOM `[aria-live]` node) shows "X moved to position N of M".
6. Check the handle target is easy to hit on 320 px and the grid tiles (2 columns under 640px, 4 above) stay readable.

## Fixes after review

- **Escape rule (P2, with the overlays group).** `useSortableList` and `useSortableTree` now listen for Escape on `window` in the capture phase for as long as a keyboard move can be undone (`watchEscape`, removed on blur, undo and unmount), and call `preventDefault()`; the overlay coordinator ignores an event that is already `defaultPrevented`. One Escape therefore undoes the move and does not also close the Drawer/Dialog the list lives in; before, a list inside a registered layer both cancelled and closed, and the undo of keyboard moves on the handle never fired because the coordinator stopped the event on `document`. Tests: `overlays/escapeSortable.test.js`. Rule text for SPEC 7.1: see `overlays/REPORT.md`, "Divergences", item 3.
- **V3 with Tree.** The folder tree here has no Tree. The combination (Tree for show, select, keyboard + this composable's handle in the node slot + files by HTML5 in the same slot) is `tree/FolderTreeSortable.vue`, tested in `tree/FolderTreeSortable.test.js` and once in Chromium. See `tree/REPORT.md`, U2.
- **Repeater.** `fields/RepeaterDemo.vue` uses `useSortableList` for the handle; `fields/repeaterSort.test.js`.
