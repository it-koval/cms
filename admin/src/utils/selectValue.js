// What the Selects of the admin (SelectField of the forms, PageSelect of the pages) share. Values travel as strings, as a native <select> sent them. Select of PrimeVue treats ''
// as «nothing chosen» and shows a blank, so an option with the value '' shows its OWN label through the #value slot (SPEC 13.6 П4, variant A), and a pick of the SAME option
// again, which Select announces as a change, sends nothing.
export const NBSP = String.fromCharCode(160) // an empty Select label keeps the height of a line

/** The model value as a string: undefined and null are ''. */
export const asText = (value) => (value === undefined || value === null ? '' : String(value))

/** The label of the option with this value (undefined when there is none). */
export const labelOf = (options, value) => options.find((o) => o.value === value)?.label

/** The handler of Select's update:model-value: emits the new string value, or nothing when it is the current one. */
export const pickHandler = (current, emit) => (v) => { if (asText(v) !== current()) emit('update:modelValue', asText(v)) }
