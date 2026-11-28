// The class of a status chip of the old markup (pub / warn / fail / new / empty) as the `severity` of a PrimeVue Tag (SPEC Т9, п. 4.1 карта «.chip»).
// userMeta.js keeps its classes (it does not change on stage 7); this is the adapter. It has the same table as src/utils/chipSeverity.js of stage 5:
// when the two stages are merged, this file is deleted and the two importers (UsersPanel, UserDrawer) take the one from @/utils/chipSeverity.js.
//   <Tag :severity="chipSeverity(statusOf(u).cls)" />
const SEVERITY = { pub: 'success', warn: 'warn', fail: 'danger', new: undefined, '': 'secondary' }

/** 'pub' -> 'success', 'warn' -> 'warn', 'fail' -> 'danger', 'new' -> undefined (the primary Tag), '' and anything unknown -> 'secondary'. */
export const chipSeverity = (cls) => (Object.prototype.hasOwnProperty.call(SEVERITY, cls || '') ? SEVERITY[cls || ''] : 'secondary')
