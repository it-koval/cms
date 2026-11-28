// Props and events shared by every field component. A field component renders <FieldShell> around its control.
export const fieldProps = {
  field: { type: Object, required: true }, // declarative field: { k, t, label, max, req, help, ... }
  modelValue: { default: undefined },
  path: { type: String, required: true }, // dotted path inside the form object, e.g. "points.2.title"
  top: { type: Boolean, default: false }, // top-level field of the form: shows the «Изменено / Отменить изменение» mark
  changed: { type: Boolean, default: false },
  error: { type: String, default: '' },
}
export const fieldEmits = ['update:modelValue', 'revert']

/** DOM id base for a field: stable per form + path. */
export const domId = (formId, path) => `${formId}_${String(path).replace(/\./g, '_')}`

/** Validation and hint references shared by native and composite field controls. */
export const fieldAria = (id, help, error) => ({
  'aria-invalid': error ? 'true' : undefined,
  'aria-describedby': [help ? id + '_h' : '', error ? id + '_e' : ''].filter(Boolean).join(' ') || undefined,
})

/** `aria-required` of a required field (SPEC 13.4 В6). Spread it next to fieldAria() on a control that takes plain attributes (InputText, Textarea, Button). */
export const fieldRequired = (required) => (required ? { 'aria-required': 'true' } : {})

/**
 * The `pt` of a PrimeVue control whose attributes do NOT fall through to the node that takes focus (SPEC 4.5.4 A): puts `aria-describedby` (the same ids as fieldAria),
 * `aria-required` and the `data-focus-target` mark on that node. `kind`: 'select' (the span[role=combobox]), 'datepicker' (the input of the date field),
 * 'switch' (the input[role=switch]), 'listbox' (the ul[role=listbox], where PrimeVue sets no aria-invalid, so it is set here).
 * `aria-invalid` of the other three comes from the `invalid` prop of the component.
 *   <Select :invalid="!!error" :pt="fieldPt('select', id, field.help, error, !!field.req)" />
 */
export function fieldPt(kind, id, help, error, required = false) {
  const a = { 'aria-describedby': fieldAria(id, help, error)['aria-describedby'], ...fieldRequired(required), 'data-focus-target': '' }
  switch (kind) {
    case 'select': return { label: a }
    case 'datepicker': return { pcInputText: { root: a } }
    case 'switch': return { input: a }
    case 'listbox': return { list: { ...a, 'aria-invalid': error ? 'true' : undefined } }
    default: throw new Error(`fieldPt: unknown kind ${kind}`)
  }
}
