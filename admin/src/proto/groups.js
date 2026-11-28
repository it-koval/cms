// Registry of the prototype groups (stage E0, prototypes P1-P8). One folder per group: ./<key>/Page.vue, loaded lazily.
// Each executor edits only its own folder. Add nothing here: the group list is fixed by the scaffold.
export const groups = {
  theme: { title: 'Theme: preset, tokens, Button, fields', load: () => import('./theme/Page.vue') },
  overlays: { title: 'Overlays: Dialog, Drawer, Popover, Menu, focus', load: () => import('./overlays/Page.vue') },
  tree: { title: 'Tree', load: () => import('./tree/Page.vue') },
  fields: { title: 'Fields: inputs, selects, locale', load: () => import('./fields/Page.vue') },
  table: { title: 'Table: DataTable, DataView, sizes', load: () => import('./table/Page.vue') },
  sortable: { title: 'Sortable and overlay selector', load: () => import('./sortable/Page.vue') },
}

export const groupKeys = Object.keys(groups)
