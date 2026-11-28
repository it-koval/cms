// Draft of src/primevue/locale.js (SPEC 5): one language module of primelocale per interface language, then our own texts on top.
// The path in import() is a literal (SPEC 5.1): Rollup then makes one chunk per language.
export const loaders = {
  en: () => import('primelocale/js/en.js').then((m) => m.en),
  ru: () => import('primelocale/js/ru.js').then((m) => m.ru),
  kk: () => import('primelocale/js/kk.js').then((m) => m.kk),
}

/** The messages of PrimeVue for an interface language (en when the language is unknown). */
export const primeLocale = (code) => (loaders[code] || loaders.en)()

/** SPEC 5.4: [path in the primelocale object, key of the admin's catalogue]. */
export const OVERRIDES = [
  ['emptyMessage', 'primevue.empty_message'],
  ['emptySearchMessage', 'primevue.empty_search_message'],
  ['emptySelectionMessage', 'primevue.empty_selection_message'],
  ['emptyFilterMessage', 'primevue.empty_filter_message'],
  ['selectionMessage', 'primevue.selection_message'],
  ['searchMessage', 'primevue.search_message'],
  ['clear', 'primevue.clear'],
  ['apply', 'primevue.apply'],
  ['today', 'primevue.today'],
  ['choose', 'primevue.choose'],
  ['cancel', 'primevue.cancel'],
  ['upload', 'primevue.upload'],
  ['aria.close', 'primevue.aria_close'],
  ['aria.collapseLabel', 'primevue.aria_collapse'],
  ['aria.expandLabel', 'primevue.aria_expand'],
  ['aria.selectAll', 'primevue.aria_select_all'],
  ['aria.unselectAll', 'primevue.aria_unselect_all'],
  ['aria.rowsPerPageLabel', 'primevue.aria_rows_per_page'],
  ['aria.prevPageLabel', 'primevue.aria_prev_page'],
  ['aria.nextPageLabel', 'primevue.aria_next_page'],
  ['aria.firstPageLabel', 'primevue.aria_first_page'],
  ['aria.lastPageLabel', 'primevue.aria_last_page'],
  ['aria.pageLabel', 'primevue.aria_page'],
  ['aria.passwordShow', 'primevue.aria_password_show'],
  ['aria.passwordHide', 'primevue.aria_password_hide'],
  ['aria.trueLabel', 'primevue.aria_true'],
  ['aria.falseLabel', 'primevue.aria_false'],
  ['aria.nullLabel', 'primevue.aria_null'],
]

/**
 * A copy of `base` (the module object is shared by every caller and must not be changed) with our texts on top.
 * `t(key)` is called WITHOUT parameters: {0} and {page} stay in the text for PrimeVue to fill. A key the catalogue does not know (t returns the key) keeps the primelocale text.
 */
export function withOverrides(base, t, table = OVERRIDES) {
  const out = { ...base, aria: { ...base.aria } }
  for (const [path, key] of table) {
    const text = t(key)
    if (text === key) continue
    const [head, tail] = path.split('.')
    if (tail) out[head][tail] = text
    else out[head] = text
  }
  return out
}
