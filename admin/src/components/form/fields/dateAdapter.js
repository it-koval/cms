// Adapter string 'YYYY-MM-DD' <-> Date for DatePicker (SPEC 4.5.2 №6). The model stays a string; a Date is built at local NOON
// so no time-zone offset (up to +-14 h) and no DST jump at midnight can move it to the neighbouring day. Never toISOString().
import { dayOf } from '@/utils/format.js'

const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/

/** '2026-03-29' -> Date(2026-03-29 12:00 local); '' / invalid / impossible day (2026-02-31) -> null. */
export function toDate(s) {
  const m = ISO_DAY.exec(s || '')
  if (!m) return null
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const date = new Date(y, mo - 1, d, 12)
  return date.getFullYear() === y && date.getMonth() === mo - 1 && date.getDate() === d ? date : null
}

/** Date -> '2026-03-29' by local calendar fields; null / invalid -> ''. */
export function fromDate(d) {
  return d instanceof Date && !Number.isNaN(d.getTime()) ? dayOf(d) : ''
}
