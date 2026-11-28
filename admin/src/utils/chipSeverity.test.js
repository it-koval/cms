import { expect, it } from 'vitest'
import { chipSeverity } from './chipSeverity.js'

it('maps the old chip classes to Tag severities', () => {
  expect(chipSeverity('pub')).toBe('success')
  expect(chipSeverity('warn')).toBe('warn')
  expect(chipSeverity('fail')).toBe('danger')
  expect(chipSeverity('new')).toBeUndefined()
})

it('an empty and an unknown class are secondary', () => {
  expect(chipSeverity('')).toBe('secondary')
  expect(chipSeverity(undefined)).toBe('secondary')
  expect(chipSeverity('whatever')).toBe('secondary')
  expect(chipSeverity('toString')).toBe('secondary')
})
