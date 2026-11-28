import { expect, it } from 'vitest'
import { workTag } from './workTag.js'

it('gives every work status its severity and class', () => {
  expect(workTag('new').severity).toBeUndefined()
  expect(workTag('progress').severity).toBe('info')
  expect(workTag('closed').severity).toBe('secondary')
  expect(workTag('spam')).toEqual({ severity: 'secondary', class: 'wc-spam line-through' })
  expect(workTag('???').severity).toBe('secondary')
})
