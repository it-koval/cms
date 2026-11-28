# P5 table: report

Files: `Page.vue`, `MatrixProto.vue`, `PermissionProto.vue`, `AdaptiveProto.vue`, `table.test.js` (15 tests, jsdom, real PrimeVue DataTable/DataView). Browser checks (layout, sticky, 375/320 px) were NOT done by me.

## Requirement -> result -> evidence

| Requirement | Result | Evidence |
|---|---|---|
| P5a: dynamic columns (v-for Column) | yes | table.test.js "renders dynamic columns", "adding and deleting a column" |
| Fields (InputText name + note) in the column header (`#header` slot) | yes | same test: 6 `thead input#mx-tn-*` and `#mx-tp-*` |
| Frozen first column (`frozen`) renders `data-p-frozen-column="true"` on body cells | yes (attribute); sticky look: browser only | "frozen first column and role=rowheader" |
| `role="rowheader"` on first column body cells via `pt.bodyCell` | yes | same test: 5 `td[role=rowheader]`, all frozen |
| ids on native elements (`InputText id`, `ToggleSwitch inputId`) for `getElementById` focus tracking | yes | "ids land on native elements" |
| `inert` reaches the DataTable root | yes | "inert is passed to the root" |
| Changed-cell class computed in `#body` (not bodyClass), cleared on revert | yes | "changed cell class..." |
| Pseudo-rows (price, group separator, none) in `value` | yes (rows render; group label only in first column) | MatrixProto.vue gridRows; counted 5 rowheaders |
| Tab order without traps | partly: no positive tabindex, all controls native; real Tab traversal/frozen overlap on 320 px not checkable in jsdom | "no positive tabindex" + browser step below |
| Frozen column on 320 px with 6 columns | not verified (browser) | Page.vue, see below |
| P5b: `rowGroupMode="subheader"` group rows | yes | "row groups as subheader rows" (2 groups) |
| Expansion row (`#expansion`, `v-model:expandedRows`) | yes, colspan = all columns | "expansion row", "expansion row cell spans all columns" |
| Group header colspan | quirk: default is columns-1 (4 of 5), source `datatable/index.mjs:1775`; fixed via `pt.rowGroupHeaderCell.colspan` | "group header cell spans all columns via pt" |
| `<th scope="row">` and a separate `<tbody>` per group (I18 reason) | no, as expected: one `<tbody>`, rows are `td role=rowheader` | "what DataTable does not give" |
| P5c: AdaptiveTable phone = DataView `#list`, `ul[role=list]` + `li.at-card`, no table in DOM | yes | "phone: only DataView list" |
| Wide = DataTable only, no DataView in DOM | yes | "wide: only DataTable" |
| `#empty` slot in both layouts | yes | "empty slot works in both layouts" |
| Layout of cards at 375 px | not verified (browser) | Page.vue |

## Proposals for SPEC decisions

- U3 (MatrixView): DataTable passes the verifiable parts of P5 (dynamic columns, header fields, frozen first column with rowheader, inert, `chg` class via `#body`, ids). Final yes/no depends on the browser criteria (frozen column on 320 px with 6 columns, Tab without traps). If the browser step passes: DataTable; otherwise native `<table class="mx">`.
- I18 (PermissionMatrix): confirmed that DataTable cannot give `th scope="row"` or a `tbody` per group; keep native `<table>` with PrimeVue controls inside, as the spec says. Subheader groups and expansion work if the decision is ever reversed, but need `pt.rowGroupHeaderCell.colspan` (PrimeVue 4.5.5 uses columns-1 for group header and group footer, `index.mjs:1775,1896`).
- I12 (AdaptiveTable): the DataView `#list` + own `ul/li` approach works and keeps a single markup in the DOM.

## What to look at in the browser

Address `#/__proto/table`. Use the width buttons (1000, 768, 375, 320) at the top; the frame is that wide. Use mobile emulation for 375/320.

1. MatrixView at 320: scroll horizontally; the first column ("Row", price, row labels) must stay pinned and opaque, not overlap header inputs; labels readable.
2. Tab through header fields and toggles: order is row-wise, no trap, focus ring visible, a focused cell scrolled under the frozen column is acceptable only if it scrolls into view.
3. Tick "inert matrix": no field in the matrix can be focused or clicked; the Add/Revert buttons above remain active.
4. Click a toggle: the cell gets a yellow background; "Revert" clears it. "Add column" adds a column and scrolls it to center.
5. PermissionMatrix: group rows "Content"/"System" span the full width; "Pages" has an expansion with the scope radios; check at 375 (horizontal scroll or squeeze).
6. AdaptiveTable: at 375 and 320 cards (li) with title left and status right, no table; at 768+ a table. Check no horizontal page scroll.

## Test runs

- `make test-admin`: 711 tests green on the last run (including 15 in table.test.js). An earlier run failed in `src/proto/fields/probe.test.js` (matchMedia in Select), not mine; it passed on the last run.
- `make lint-admin`: my files are clean; 2 errors in other group's file `src/proto/sortable/useSortableList.js` (127:9 `keys`, 307:9 `nameOf` unused), not fixed.

## Shared-file requests

None.
