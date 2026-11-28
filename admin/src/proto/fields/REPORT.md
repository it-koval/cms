# P4 fields: report (U4 Accordion repeater, U5 FileUpload capture)

Files (all in `admin/src/proto/fields/`): `fieldPt.js` (draft of `fieldPt()`/`fieldBind`, SPEC 4.1 obligation 1), `dateAdapter.js`, `OtpField.vue`, `RepeaterDemo.vue`, `Page.vue` (demo `#/__proto/fields`), `setup.js`, tests `domMap.test.js`, `date.test.js`, `select.test.js`, `otp.test.js`, `upload.test.js`, `accordion.test.js`, and (review) `repeaterSort.test.js`. Real PrimeVue 4.5.5 in jsdom. No browser check was done by the author; the review round added no browser check for this group (only what is said below).

## Requirement -> result -> evidence

| Requirement (SPEC Э0 step 4, П4) | Result | Evidence |
|---|---|---|
| Real DOM: `id`, `name`, `aria-invalid`, `aria-describedby`, `aria-label`, `aria-labelledby`, `autocomplete` of InputText, Password, Select, MultiSelect, Listbox, AutoComplete, DatePicker, Checkbox, ToggleSwitch, RadioButton, Slider, ColorPicker land on the focus target through `fieldBind()` | yes, for all 12 kinds | `domMap.test.js` `it.each(kinds)` x2 (attributes; `aria-labelledby`) |
| Where plain attributes go without the helper (what not to rely on) | recorded: Password, Select, MultiSelect, Listbox, Checkbox, ToggleSwitch, RadioButton, Slider, ColorPicker put `id` / `aria-describedby` / `aria-label` on the root, not on the focus target | `domMap.test.js` "naive fallthrough" |
| InputText `type="number"`: `<input type=number>`, `update:modelValue` carries a STRING, empty is `''` (the NumberField adapter is ours) | yes | `domMap.test.js` last describe |
| DatePicker <-> `'YYYY-MM-DD'` without a shift at the day boundary in two extreme zones (+14 h, -11 h) and DST zones (New York, Havana changes at midnight) | yes with `dateAdapter.js`; the naive conversion DOES shift | `date.test.js` (zones x 7 days incl. leap day; empty / garbage / impossible day; clear; manual invalid text; disabled) |
| Select: `<label for>` bound with `labelId` (not `inputId`): click on the label focuses the combobox; `aria-labelledby` to `<id>_l` | yes; with `inputId` the label click does nothing; the listener is bound once in `mounted()`, a label that appears later is not wired | `select.test.js` "Select <-> label for" (4 tests) |
| Select `#value` slot for a selected disabled option and for a value missing from the options | yes | `select.test.js` 149, 162 |
| **Select: option with value `''` shows its own label** (SPEC 4.5.2 No 10, Р2) | **no** | below |
| FileUpload basic: `capture` reaches the inner `<input type=file>` through `pt.input` (U5) | yes | `upload.test.js` "capture (U5)" (3 tests: with pt yes; without pt the plain attribute lands on the root; two instances side by side) |
| FileUpload basic: Space opens the picker through `chooseButtonProps.onKeyup` (I7) | yes; without `onKeyup` Space opens nothing (stock) | `upload.test.js` "opening the picker from the keyboard" (6 tests) |
| FileUpload hidden native input is not a tab stop | **was no, fixed by `pt.input.tabindex = -1`** | `upload.test.js` "review fix" (and the old test that records the stock `tabIndex 0`); `Page.vue` passes it |
| InputOtp (I17): 6 digits, paste "123 456" / "123-456", `autocomplete=one-time-code` on the first cell, Enter submits | yes with `OtpField.vue` (our paste handler, per-cell labels); stock InputOtp drops "123 456" and "123-456" and gives the cells no names | `otp.test.js` |
| Accordion repeater (U4): keyboard between headers, `lazy`, actions outside the header, single open, readonly = all open, reorder, nested | yes, with the caveats below | `accordion.test.js` (16 tests) |
| Accordion repeater with the I15 handle (SPEC 13.3) instead of Up/Down buttons | yes (review) | `repeaterSort.test.js` (13 tests) |

## Disagreements with the SPEC and proposals

1. **Select with `''` (SPEC 4.5.2 No 10, Р2).** `BaseEditableHolder`'s immediate watcher resets `d_value` to `undefined` for `''`, so the option with value `''` never shows its own label, neither initially nor when the parent changes the prop to `''`, and is never `aria-selected` in the overlay (`select.test.js` "FINDING" x3). Two workarounds are tested: **A** - a `#value` slot that reads OUR model (not the slot argument `value`, which is `undefined` for `''`) and takes the label from the options list; **B** - a non-empty sentinel for "none" in the adapter (`'' <-> '__none__'`), which works natively (label and `aria-selected`). Without the explicit "none" option the same `''` shows the placeholder. Proposal: SPEC 4.5.2 No 10 is rewritten as "our Select wrapper shows the label of the `''` option through `#value` reading its own model (A)" or "the adapter maps `''` to a sentinel (B)". A keeps the model unchanged (what screens and the server see is `''`); B needs the mapping at every place that reads or writes the value. I do not choose.
2. **Accordion `readonly` (every item open, header click cannot close).** Accordion mutates its own `d_value` on a header click even when the parent ignores the event; the panel really closes (`accordion.test.js` "without the fresh-array answer"). The workaround in `RepeaterDemo.vue` is a NEW array in the `value` computed on every `update:value` event (`roValue`), which overwrites Accordion's copy. It depends on Accordion replacing its `d_value` when the prop changes by identity; a change in PrimeVue's watcher can break it silently, the test would show it. Alternative for the SPEC: readonly renders the contents without Accordion (a plain list of sections).
3. **`lazy` and `aria-controls`.** With `lazy` a collapsed header points `aria-controls` at an id that is not in the DOM (`accordion.test.js` "caveat"). A dangling `aria-controls` is harmless to most readers but fails strict a11y checkers. Options: drop `lazy` and unmount the content with `v-if` of our own, or remove `aria-controls` through `pt.header` for collapsed items. Not decided.
4. **Listbox with `filter`: `aria-owns`.** The `id` goes by `pt.list`, but `aria-owns` of the filter still names the old `<$id>_list`; recorded as a comment in `fieldPt.js` only, and now with a test (`domMap.test.js` "Listbox caveat", expects at least one dangling `aria-owns`). Proposal: `fieldBind('listbox')` documents it, and `Listbox` with `filter` is not used until SPEC says how to repair the id (or set `pt.pcFilter` `aria-owns` to the same id).
5. **FileUpload hidden input `tabindex`.** PrimeVue hides the native input with CSS and leaves `tabindex` at the default. `pt.input = { capture, tabindex: -1 }` fixes it and keeps both capture and the picker; add `tabindex: -1` to the U5 recipe in SPEC 4.5.2 / MediaView.

## U4 with the handle (review finding)

`RepeaterDemo.vue` no longer has Up/Down buttons. A `<button>` handle (`pi-bars`, `useSortableList` from `../sortable`) stands left of `AccordionHeader`, as its own element, not inside the header. Checked in `repeaterSort.test.js`:

- ArrowUp/Down/Home/End on the handle move the item; the focus stays on the same item's handle (keyed, same element), does NOT walk along the headers, Accordion does not toggle; the handle is not inside a header, so Accordion's header keys never see it.
- The header's own arrows still walk along the headers (wrap-around) and move no items; Enter/Space on the header toggle, a click on the handle does not.
- Pointer drag with mouse and finger: live preview, one `reorder` on release, the open item stays open (`aria-expanded` true at its new place); Escape during a drag restores the order and commits nothing; Escape after keyboard moves undoes them.
- The move is announced in the live line ("Item 1 moved to position 2 of 4").
- Tab order in a row: handle, header, Remove.

Decision on U4: **Accordion stays as the repeater** (keyboard works and `lazy` works; the caveats above are fixes, not blockers), but the repeater to adopt is the one with the handle. Not checked: the look of the handle next to the header, a drag while a tall panel is open (the hit area is the header row only, by design here), autoscroll of the page, touch on a real phone, animation of the opening panel during a drag (jsdom has none). These belong to the browser/9.6 step.

## U5

`pt.input.capture` reaches the inner input: **FileUpload basic + `pt.input.capture` works** (U5 holds), with the `tabindex` addition above.

## Not checked

Browser look and the demo page `#/__proto/fields` on 375 / 320 px; real screen reader output; real mobile camera.
