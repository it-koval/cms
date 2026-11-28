// DRAFT of the Э3 `fieldPt()` (SPEC 4.1 obligation 1): props that put id, name, aria-invalid, aria-describedby,
// aria-label / aria-labelledby and autocomplete on the element that really takes focus, for every PrimeVue field.
// Verified against the real DOM of PrimeVue 4.5.5 by domMap.test.js. Returns an object to `v-bind` on the component.
//
// o: { id, name, invalid, describedby, labelledby, label, autocomplete }
const aria = (o) => ({
  ...(o.invalid ? { 'aria-invalid': 'true' } : {}),
  ...(o.describedby ? { 'aria-describedby': o.describedby } : {}),
})

export function fieldBind(kind, o) {
  const label = { ...(o.label ? { ariaLabel: o.label } : {}), ...(o.labelledby ? { ariaLabelledby: o.labelledby } : {}) }
  const ac = o.autocomplete ? { autocomplete: o.autocomplete } : {}
  switch (kind) {
    case 'inputtext': // root is the <input>: everything falls through
      return { id: o.id, name: o.name, invalid: !!o.invalid, ...ac, ...aria(o), ...(o.label ? { 'aria-label': o.label } : {}), ...(o.labelledby ? { 'aria-labelledby': o.labelledby } : {}) }
    case 'password': // root is a <div>: id goes by inputId; the rest by inputProps (Password is the only one that has it)
      return { inputId: o.id, name: o.name, invalid: !!o.invalid, ...label, inputProps: { ...ac, ...aria(o) } }
    case 'select': // focus target is span.p-select-label (labelId, not inputId: SPEC Д6)
      return { labelId: o.id, name: o.name, invalid: !!o.invalid, ...label, pt: { label: { ...(o.describedby ? { 'aria-describedby': o.describedby } : {}) } } }
    case 'multiselect': // focus target is the hidden input[role=combobox]
      return { inputId: o.id, name: o.name, invalid: !!o.invalid, ...label, pt: { hiddenInput: aria(o) } }
    case 'listbox': // focus target is ul[role=listbox] (the Tab stop is a hidden span that hands focus over). `id` prop would land on the root <div>, so id goes by pt.list; with `filter` its aria-owns still names the old <$id>_list (caveat in REPORT.md)
      return { name: o.name, invalid: !!o.invalid, ...label, pt: { list: { ...aria(o), ...(o.id ? { id: o.id } : {}) } } }
    case 'autocomplete':
      return { inputId: o.id, name: o.name, invalid: !!o.invalid, ...label, ...ac, pt: { pcInputText: { root: aria(o) } } }
    case 'datepicker':
      return { inputId: o.id, name: o.name, invalid: !!o.invalid, ...label, ...ac, pt: { pcInputText: { root: aria(o) } } }
    case 'checkbox':
    case 'toggleswitch':
    case 'radiobutton':
      return { inputId: o.id, name: o.name, invalid: !!o.invalid, ...label, pt: { input: aria(o) } }
    case 'slider': // focus target is span[role=slider]; Slider has no name and no invalid prop
      return { ...label, pt: { handle: { ...aria(o), ...(o.id ? { id: o.id } : {}) } } }
    case 'colorpicker': // focus target is the readonly preview <input>; ColorPicker has no aria props at all
      return { inputId: o.id, name: o.name, invalid: !!o.invalid, pt: { preview: { ...aria(o), ...(o.label ? { 'aria-label': o.label } : {}), ...(o.labelledby ? { 'aria-labelledby': o.labelledby } : {}) } } }
    default:
      throw new Error('unknown field kind ' + kind)
  }
}
