# P3 tree: report (U1 pages / collection / menus, U2 media folders)

Files (all in `admin/src/proto/tree/`): `ProtoTree.vue` (the SortableTree contract rebuilt on PrimeVue Tree), `treeNodes.js` (pure data conversion over `treeOps.js`), `FolderTreeProto.vue` (media folders, HTML5 drag), `FolderTreeSortable.vue` (review: media folders, folders moved by the handle with `useSortableTree`), `Page.vue` (demo `#/__proto/tree`), `data.js`, `testkit.js`, tests `ProtoTree.test.js`, `ProtoTree.perf.test.js`, `treeNodes.test.js`, `FolderTreeProto.test.js`, `FolderTreeSortable.test.js`. Real PrimeVue 4.5.5 Tree in jsdom, plus Chromium measurements and one real drag in the review round.

## Important: what the nine items were proved with

SPEC 1.4.2 U1 says: "Tree directly in three places, data conversion in `treeNodes.js` over `treeOps.js`", and in the decision on P3: all nine items passed -> the three screens move to `Tree` **directly**. There is no "adapter over Tree" variant.

The nine items below pass only through `ProtoTree.vue`, a 280-line wrapper that repeats the whole contract of `SortableTree`: handle, own `dragover` verdict and reason, Alt+arrows, focus restore, the phone menu, the open/folded model (`folded` / `opened` / `version`), the live region, the `Out` component that avoids slot remounting, tools only on the active row. Without the wrapper (Tree used directly in a screen) items 1, 3, 6, 7 and 8 are not met, and 2, 4, 5 are met only through the `treeNodes.js` + `treeOps.js` functions that the wrapper calls. Item 9 is not met. So the evidence does not show "Tree directly works"; it shows "Tree works as the body of a wrapper that is a new shared component".

Per SPEC 1.4.2 the result is therefore: **U1 = `SortableTree` stays** (own DnD inside, buttons -> `Button`, menu -> `ActionMenu`, reason -> `Message`), unless the owner changes the SPEC and accepts `ProtoTree` as a new shared component in place of `SortableTree`. I do not decide this; both options are for Claude/the owner. What each costs:

- Keep `SortableTree`: no Tree in the three screens; PrimeVue only for the pieces inside it. Item 9 is not at risk.
- Accept `ProtoTree` as the shared component: the SPEC rule "directly" must be rewritten, `SortableTree.vue` is replaced by `ProtoTree` with the same props/events (they were kept identical on purpose), item 9 needs a fix first (see below).

## P3 / U1: the nine items (requirement -> result -> evidence)

"By Tree" = what the unchanged PrimeVue Tree gives. "By wrapper" = logic that lives in `ProtoTree.vue`.

| # | Requirement | Result | By | Evidence |
|---|---|---|---|---|
| 1 | Drag only by the handle (rows with inputs) | yes after the review fix, wrapper only | Tree honours `draggable:false` on the row, but takes ANY bubbling `dragstart`; the wrapper guard `if (!dragKey) return` in `onNodeDrop` is what makes it true | `ProtoTree.test.js` "1." (attributes), "1b." (review): `dragstart` on `<a href>` and on `<input>` inside a row, then drop on another row: 0 moves. The raw-Tree test shows the same drag DOES end in a `node-drop` with `accept` without the guard. The guard was missing before the review: the new tests failed (1 move) |
| 2 | before / inside / after = `dropPosition` -1 / 0 / 1 = `treeOps.move` | yes | Tree gives `dropPosition`; mapping to `treeOps.move` is `treeNodes.js` | `ProtoTree.test.js` "2." (pages, collection records with string ids, drop on itself) |
| 3 | Refusal with a reason: `:validate-drop="true"`, first `node-drop` only, `accept()` never called | yes | Tree: the event and the guard; the verdict BEFORE the drop (mark, `dropEffect`, text) is the wrapper's own `dragover` | `ProtoTree.test.js` "3." (raw Tree emits one `node-drop` with `accept`, data untouched; refusal visible before the drop) |
| 4 | `maxDepth` (menu: 2 levels) | yes | `treeOps` | `ProtoTree.test.js` "4." |
| 5 | Locked home page | yes | Tree refuses to start a drag from `draggable:false`; "nobody's place before/after Home" is ours | `ProtoTree.test.js` "5." |
| 6 | Alt+arrows and focus after redraw | yes | wrapper (Tree has nothing like it) | `ProtoTree.test.js` "6." |
| 7 | Phone: "Move" + two taps | yes | wrapper (`Menu`, 4 steps) | `ProtoTree.test.js` "7." |
| 8 | Open / fold: `startClosed`, `foldable=false`, `expandAll`, `collapseAll`, `reveal` | yes | Tree: `aria-expanded`, twist; the model and the methods are the wrapper's | `ProtoTree.test.js` "8." |
| 9 | 500 nodes without noticeable delay | **no (not proved, borderline fail)** | Tree itself | below |

### Item 9: numbers

jsdom (`make test-admin`, `ProtoTree.perf.test.js`, upper bound only): Tree draw ~4.9-6.0 s, Alt+Down ~0.6-0.7 s; old `SortableTree` draw ~0.43-0.46 s. The test asserts only `draw < 60000 ms`, which proves nothing; the jsdom numbers are a comparison, not a threshold.

Chromium (the Chromium pane of the app, Chrome 156, 1024 px wide, dpr 2; `#/__proto/tree` section "500 nodes"; time from the click / key to "DOM and layout ready", paint not included; two draws, three moves each):

| | Tree (`ProtoTree`), row tools off | Tree, row tools on | old `SortableTree` |
|---|---|---|---|
| draw 500 nodes | 347, 362 ms | 310, 337 ms | 98, 49 ms |
| Alt+Down on one row (move + redraw) | 150, 154, 156 ms | 181, 104, 171 ms | not measured |

Tree is about 4-7 times slower to draw than the old tree, a move takes 100-180 ms with 500 nodes. The tools are drawn only for the active row (otherwise 500 rows x 4 Buttons cost seconds); that trick is part of the wrapper. Against the threshold proposed in the review ("a move under 100 ms") this is not met; "drawing under half a second" is. Item 9 stays unproved until a threshold is accepted. The page now has a button "Draw 500 (old SortableTree)" for the same measurement of the baseline in a browser.

## P3 / U2: media folders

The review found that the first prototype (`FolderTreeProto.vue`, HTML5 drag for folders through Tree) ignores `dropPosition` -1 / 1 ("until the owner approves ordering"), but the owner approved V3 (SPEC 13.4 has priority): folders are reordered with the same handle and the composable of I15 (pointer events, no HTML5 DnD, zones before / after / inside, `PATCH { parentId, position }`). The group "sortable" built `sortable/FolderTree.vue` without Tree. Nobody had tested the combination "Tree for show, select, keyboard + handle on pointer events in the node slot + files received by HTML5 in the same slot". This is now `FolderTreeSortable.vue`:

- Tree with `draggable-nodes=false`, `droppable-nodes=false`: it only shows, selects, opens, gives the keyboard.
- A handle `<button>` (`pi-bars`, `touch-action:none`) in the slot, `v-bind="sort.handleProps(node)"` of `useSortableTree`; "No folder" is the virtual root of the composable (a folder dropped INSIDE it becomes top-level, parent null; before / after it and outdent of a top-level folder are ignored); "All files" has no handle and is no target.
- Files (plain tiles, HTML5) are taken by the root of the same slot (`.ft-lab`), exactly as in `FolderTreeProto.vue`.
- Result `move-folder { id, parentId, position }`; a keyboard undo emits `restore(rows)`.

| Requirement | Result | Evidence (`FolderTreeSortable.test.js`) |
|---|---|---|
| Show, select, open, keyboard from Tree | yes | "Tree keeps its own keyboard on the row": Enter selects, ArrowDown goes to the next row, the twist folds, nothing moves |
| Move by mouse, finger, pen: inside / before / after, live mark while holding, one `move-folder` on release | yes | `describe.each(mouse, touch, pen)` (6 tests x 3) |
| No move into itself / own branch; "All files" no target; Escape during the drag moves nothing; a click on the handle does not select | yes | same describe |
| Keyboard on the handle: arrows move among brothers, Right nests into the brother above (that branch opens), Left takes out after the parent; focus stays on the handle (Tree redraws a node that gets a new parent: the component puts the focus back); Escape undoes (`restore`) | yes | "arrows on the handle against the keyboard of Tree" (5 tests) |
| Handle arrows do not move Tree's selection and Tree's row arrows do not move folders | yes | same |
| Files on a row still work next to the handle; "All files" and no-edit refuse (Tree answers `dropEffect none`); folder drag sends no files and tile drag starts no move | yes | "files from the tiles in the same slot" (3 tests) |
| No right to edit: no handles | yes | "what is drawn" |
| Real browser: pointer drag of "Documents" onto "Events" | yes: log shows `folder PATCH f4 -> parentId f2, position 0`, the folder is drawn under Events | Chromium pane, `#/__proto/tree`, section "Media folders, V3 variant" |
| Touch on a real phone, autoscroll in a long tree | not checked | SPEC 9.6 |

Findings for U2:
1. The node slot of Tree CAN take `dragover` / `drop` of files and pointer-event handles (the condition of U2 "slot does not allow dragover/drop" is not met). So the U2 outcome "Tree / FolderTree stays" is supported for the V3 variant, **if the V3 variant (handle) replaces the HTML5 drag of folders**. `FolderTreeProto.vue` (HTML5 for folders) does not match V3 and should not be the base.
2. The handle is a tab stop on every row (test "Tab stops"): a tree with 500 rows would have 500 Tab stops next to Tree's own roving tabindex. Proposal: handle `tabindex=-1` and a Tree-row key that moves focus to its handle (for example F2 or Alt+Space), or accept the extra stops. Not decided here; the same holds for `ProtoTree`.
3. `restore` after a keyboard undo needs a bulk "set order" request from the real screen (each arrow press already `PATCH`es, as the SPEC wants).

## Disagreements with the SPEC and proposals

- U1: see "What the nine items were proved with". Decision for Claude/the owner.
- U2: see findings above.
- The `Out` workaround (a functional component that calls the consumer's slot, because a `<slot>` outlet inside Tree's slot makes the compiler mark Tree's slots as forwarded and Tree remounts every row on each update) is a hard requirement for any code that wraps Tree slots, not only `ProtoTree`.

## Open in the browser (no automatic check)

`#/__proto/tree` at 375 and 320 px: the phone menu, handle size, focus ring; the pages tree with 500 nodes; touch drag in `FolderTreeSortable`.
