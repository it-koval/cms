// The control of a field that takes focus when the page editor, a settings preview or an error list sends the person to the field (SchemaForm.focusField).
// The contract (SPEC 4.5.4 B): a field marks the control that takes the focus with `data-focus-target` (fieldPt() and the fields of this folder do it).
// A plugin field that does not mark one still works: the first control of the usual kinds, outside the label row (that row holds the «Отменить изменение» button),
// except the switch, whose control stands in the label row.
const FALLBACK = 'input:not([type=checkbox]):not([type=file]),textarea,[contenteditable="true"],[role=combobox],[role=listbox],[role=switch],button'

/** The control to focus inside the element of a field (the one with data-field-path), or null. */
export function focusTargetOf(el) {
  if (!el) return null
  return el.querySelector('.rt [contenteditable="true"]')
    || el.querySelector('[data-focus-target]')
    || [...el.querySelectorAll(FALLBACK)].find((x) => !x.closest('.lbl') || x.matches('input[role=switch]'))
    || null
}
