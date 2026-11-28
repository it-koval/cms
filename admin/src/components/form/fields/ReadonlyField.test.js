// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest'
import { reactive } from 'vue'
import ReadonlyField from './ReadonlyField.vue'
import { mountField, resetOverlays } from '../fieldTestKit.js'

let m
afterEach(async () => { m?.unmount(); m = null; await resetOverlays() })
it('is a calm note with a link, not an alert', async () => {
  m = await mountField(ReadonlyField, reactive({ field: { label: 'Where', text: 'Edit it in', link: '/settings', linkText: 'the settings' }, path: 'where' }))
  const note = m.root.querySelector('.p-message')
  expect(note.getAttribute('role')).toBe('note')
  expect(note.getAttribute('aria-live')).toBe('off')
  expect(m.root.querySelector('[role=alert]')).toBeNull()
  expect(note.textContent).toContain('Edit it in')
  expect(note.querySelector('a').getAttribute('href')).toBe('/settings')
  expect(m.root.querySelector('.lbl').textContent).toBe('Where')
  expect(m.root.querySelector('.ro')).toBeNull()
})
it('has no link when none is given', async () => {
  m = await mountField(ReadonlyField, reactive({ field: { label: 'Where', text: 'Nothing to do' }, path: 'where' }))
  expect(m.root.querySelector('a')).toBeNull()
})
