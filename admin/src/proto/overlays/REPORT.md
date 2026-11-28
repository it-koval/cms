# P2 overlays and P8 overlay selector: report

Files (all in `admin/src/proto/overlays/`): `overlayStack.js` (draft of `ui/overlayStack.js`, SPEC 7.1), `confirmAdapter.js`, `toastAdapter.js` (SPEC 2.5), `ActionMenu.vue`, `PopoverSheet.vue`, `AppOverlaysProto.vue`, `fixtures.js`, `harness.js`, `Page.vue` (demo `#/__proto/overlays`), tests `overlayStack.test.js`, `overlaySafety.test.js`, `adapters.test.js`, `actionMenu.test.js`, `popoverSheet.test.js`, `drawerLeft.test.js`, `selector.test.js`, and (review) `escapeSortable.test.js`. All tests run on the real PrimeVue 4.5.5 components in jsdom. Browser-only things were checked once in the review round (Chromium, 375 px emulation), see the last section.

## P2: requirement -> result -> evidence

| Requirement (SPEC Э0 step 4, П2) | Result | Evidence |
|---|---|---|
| Scenarios of `overlaySafety.test.js:21-79` on real Dialog / Drawer / Popover / ConfirmDialog (Escape closes only the top confirmation, lower editor kept; popover closes, focus back to anchor) | yes | `overlaySafety.test.js` (both lower kinds, `describe.each`) |
| One Escape = one layer, `close()` once; z-index decides, not DOM order; a layer already hiding does not shadow the one below | yes | `overlayStack.test.js` "one press, one layer" (3 tests) |
| Negative control: PrimeVue alone closes Dialog and Drawer together | yes (shows why the coordinator is needed) | `overlayStack.test.js` "negative control" |
| Select with `filter` and DatePicker inside Dialog: first Escape closes the panel, second the Dialog, typed value stays | yes | `overlayStack.test.js` "Select with filter and DatePicker inside a Dialog" |
| Visible Tooltip does not stop Escape | yes | `overlayStack.test.js` "Tooltip" |
| Focus return: Drawer (coordinator does it), Dialog (PrimeVue does it, `restoreFocus:false`), Popover, Menu | yes | `overlayStack.test.js` "focus return", `actionMenu.test.js`, `popoverSheet.test.js` |
| Menu popup focuses its list before `show`: `initial` moves focus, `remember(el)` brings it back | yes; without `remember(el)` focus cannot return | `overlayStack.test.js` 118, 126 |
| Initial focus and the touch rule (filled text field not focused on a finger / phone width) | yes | `overlayStack.test.js` "initial focus and the touch rule" (5 tests) |
| `ActionMenu`, both branches: Menu popup from 768 px over a Drawer; bottom Drawer with inline Menu on a phone (Escape, choose, focus back, `hide()`, `toggle()` twice) | yes | `actionMenu.test.js` (7 tests) |
| `PopoverSheet`: class/style of the consumer on the root of the overlay in both branches, `initial`, focus back, toggle | yes | `popoverSheet.test.js` |
| Adapters 2.5: `confirm()` before `attachConfirmHost()`; two synchronous calls around the attach; replacing a plain confirmation by a danger one gives focus on Cancel, both `pt.transition` hooks fire; one settle per Cancel / cross / Escape | yes | `adapters.test.js` "confirm()" (5 tests) |
| `TOAST_PT` as a pt function gives `role=status/aria-live=polite` (success), `role=alert/assertive` (error); `dismiss({id})`; queue before `attachToastHost()`; limit three; undo button | yes | `adapters.test.js` "toast" (6 tests) |
| Sidebar I20: `Drawer position=left :modal=false :dismissable=false` (mask has `pointer-events:none`, no `.p-overlay-mask`, `role=complementary`), Escape closes it through the coordinator | yes | `drawerLeft.test.js` |
| Scroll lock (7.3) with stacked modal layers | yes, with our counter; PrimeVue alone has none | `drawerLeft.test.js` "scroll lock" + "negative control" |
| Class/style on the roots (7.2): Dialog -> `.p-dialog`, Drawer -> `.p-drawer`, position class on the mask | yes | `drawerLeft.test.js` last describe |
| Dialog and Drawer by `--vvh` | yes in Chromium (review); not by a test; iOS not checked | see "Review round: `--vvh`" below |
| Escape while a sortable list (I15) inside a layer is being dragged or has undoable keyboard moves | yes after the review fix | `escapeSortable.test.js` (4 tests) |

## P8: `OVERLAY_SELECTOR`

| Requirement | Result | Evidence |
|---|---|---|
| Every overlay and panel is exactly one direct child of `body` matched by `OVERLAY_SELECTOR`, with a computed `z-index` > 1000 | yes for every kind in `KINDS` (Dialog, Drawer right / modeless left / bottom sheet, Popover, Menu popup, Select, MultiSelect, DatePicker, AutoComplete, ColorPicker, TreeSelect, CascadeSelect, TieredMenu popup, ContextMenu; ConfirmPopup and ConfirmDialog in their own tests) | `selector.test.js` `it.each(KINDS)`, "ConfirmPopup", "ConfirmDialog" |
| Tooltip and Toast are in body but never candidates | yes (`IGNORED_SELECTOR`) | `selector.test.js` |
| Nothing inside page content matches a stray class | yes | `selector.test.js` |
| `z-index` grows with nested opening Dialog > Select > MultiSelect > Drawer > Popover > Menu > ConfirmDialog | yes | `selector.test.js` "z-index grows" |
| Mixed layers with reversed DOM order (confirmation from `AppOverlays` over a screen Drawer) close one by one from the top | yes | `selector.test.js` "mixed layers" |

The list in `overlayStack.js` (`OVERLAY_SELECTOR`) is the result of P8: the SPEC 7.1 starting set plus `.p-treeselect-overlay`, `.p-cascadeselect-overlay`, `.p-tieredmenu-overlay`, `.p-contextmenu`, `.p-confirmpopup`. Proposal: the real `ui/overlayStack.js` takes this list as it is.

## Divergences from the SPEC and proposals (Claude decides, before Э2)

These are things the draft does beyond SPEC 7.1 / 7.3, and the review found. Each is backed by a test; none is applied to the SPEC by me.

1. **`useLayer({ scrollLock, modeless })`, `unregister`, `onAfterHide` (SPEC 7.1, 7.3).** PrimeVue has no counter for the body scroll lock (`drawerLeft.test.js` "negative control: PrimeVue alone"): the first of two stacked modal layers to hide removes `p-overflow-hidden` for both. The draft puts the class back in `onAfterHide` when another open layer has `scrollLock`. Proposal for 7.3: adopt the `scrollLock` option and the `after-hide` re-lock.
2. **`modeless` layers and `hasOpenOverlay()` (SPEC 7.1, I20).** The editor sidebar is a modeless Drawer that is open all the time. Without the `data-itk-modeless` marker it would count as an open overlay and switch the global Escape of the page editor off (`drawerLeft.test.js` "without the modeless flag ... the finding"). Proposal: adopt the marker; `hasOpenOverlay()` ignores marked layers.
3. **Escape rule (review fix, proposal for 7.1).** The coordinator listens on `document` in the capture phase and used to ignore `event.defaultPrevented`. A drag session of `useSortableList` listens on `window` in the capture phase (runs first) and calls `preventDefault()`; so one Escape both cancelled the drag and closed the Drawer/Dialog. Worse, an Escape on the handle after keyboard moves never reached the handle: the coordinator calls `stopImmediatePropagation()` on `document`. Fix: (a) the coordinator returns on `event.defaultPrevented` (`overlayStack.js`, `onKeydown`); (b) `useSortableList` / `useSortableTree` listen for Escape on `window` (capture) while a keyboard move can be undone (`watchEscape` in `sortable/useSortableList.js`) and call `preventDefault()`. Rule text for 7.1: "A component that takes an Escape (drag session, undoable move) calls `preventDefault()` on window in the capture phase; the coordinator ignores an event that is already `defaultPrevented`. The next Escape closes the layer." Tests: `escapeSortable.test.js` (Escape during a pointer drag inside a Drawer restores the order and the Drawer stays; the same after keyboard moves; after blur the moves are no longer undoable and Escape closes the Drawer).
4. **Mask positioning for `--vvh` (SPEC 7.2, found in review in Chromium).** `Dialog` and `Drawer` write `position:fixed; height:100%; top:0; align-items:center` INLINE on their mask, and the theme gives the Drawer panel `height:100%` / `10rem` through `.p-drawer-right .p-drawer` / `.p-drawer-bottom .p-drawer`. The demo CSS of this prototype put `top/height: var(--vvt/--vvh)` and `bottom: var(--vvb)` on the panels and `align-items:flex-end` on the mask without `!important`: in a real browser none of that applied. Fixed in `Page.vue` and verified: rules go on the MASK (`.p-dialog-mask:has(> .ov-dlg)`, `.p-drawer-mask:has(> .ov-drawer)`, `.p-drawer-mask:has(> .itk-sheet)`, and the sidebar mask) with `!important`, the panel then fills the mask (right) or sits at its bottom (sheet). Proposal for 7.2 and `prime.css`: write the `--vvt/--vvh` rules on the mask of Dialog and Drawer with `!important` (and say why in a comment); `--vvb` is not needed because the mask already ends at the bottom of the visual viewport.

## Review round: `--vvh` in Chromium (review finding "П2 --vvh")

Chromium pane emulating 375x812 (mobile), `#/__proto/overlays`, `--vvh` set on `<html>` by hand to 812, 420 and 300 px, `--vvt` 0:

| Layer | --vvh 812 | 420 | 300 |
|---|---|---|---|
| Dialog (sheet from the bottom): mask height / panel top..bottom | 812 / 411..812 | 420 / 24..420 | 300 / (panel max-height = vvh - 24, bottom-aligned) |
| Drawer right (`ov-drawer`): panel height | 812 | 420 | 300 |
| `itk-sheet`: mask height, panel bottom inside the mask | 812, 812 | 420, 420 | 300, 300 |

(Before the fix of item 4 the Drawer panel stayed 812 high and the sheet stuck to the bottom of the full viewport at every `--vvh`; the Dialog mask stayed 812.) Not verified: the real behaviour on iOS (keyboard, visual viewport scrolling, `env(safe-area-inset-*)`); this goes to SPEC 9.6 for the owner. The page in this pane had animations paused, so panel positions were read from layout (`offsetTop`), not from the final screen position.

## Other notes

- `Page.vue` and jsdom tests cover what is observable; the look, focus ring and touch feel were not judged.
- No packages added, no files outside the allowed ones changed.
