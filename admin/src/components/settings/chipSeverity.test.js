import { describe, expect, it } from 'vitest'
import { chipSeverity } from './chipSeverity.js'
import { STATUS } from './userMeta.js'

describe('chipSeverity', () => {
  it('maps the chip classes to the severities of Tag', () => {
    expect(chipSeverity('pub')).toBe('success')
    expect(chipSeverity('warn')).toBe('warn')
    expect(chipSeverity('fail')).toBe('danger')
    expect(chipSeverity('new')).toBeUndefined()
    expect(chipSeverity('')).toBe('secondary')
    expect(chipSeverity(undefined)).toBe('secondary')
    expect(chipSeverity('whatever')).toBe('secondary')
  })
  it('covers every status of a user', () => {
    expect(Object.fromEntries(Object.entries(STATUS).map(([key, s]) => [key, chipSeverity(s.cls)]))).toEqual({ active: 'success', invited: 'warn', blocked: 'secondary' })
  })
})
