// The `pt` of a Message that only reports a state: a polite live region instead of the assertive role="alert" Message has by default
// (a note, a readiness line or a result must be read in its place and never interrupt; an error that needs action keeps the default).
//   <Message severity="info" :pt="STATUS_PT">…</Message>
export const STATUS_PT = { root: { role: 'status', 'aria-live': 'polite' } }
