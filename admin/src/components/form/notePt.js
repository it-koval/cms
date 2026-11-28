// The passthrough of a calm note (SPEC 4.4.3): Message of PrimeVue is a role="alert" with an assertive live region by default, a note must be read in its place and never interrupt.
// One module for ReadOnlyNote and, on stage 3, for the read-only field and the empty repeater.
//   <Message severity="secondary" size="small" :closable="false" :pt="NOTE_PT">…</Message>
export const NOTE_PT = { root: { role: 'note', 'aria-live': 'off' } }
