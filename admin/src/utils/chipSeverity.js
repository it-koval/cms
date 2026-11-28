// The class of a status chip of the old CSS contract (`pub`, `warn`, `fail`, `new`, '') as the `severity` of a PrimeVue Tag (SPEC 4.1, 4.7).
// healthChecks.js and userMeta.js still give the old classes; this adapter is the only place that knows the mapping.
//   <Tag :value="text" :severity="chipSeverity(cls)" />
const MAP = { pub: 'success', warn: 'warn', fail: 'danger', new: undefined }

export function chipSeverity(cls) {
  return Object.hasOwn(MAP, cls) ? MAP[cls] : 'secondary'
}
