// @vitest-environment jsdom
import { h, provide } from 'vue'
import { afterEach, expect, it, vi } from 'vitest'
import SchemaEmptyNote from './SchemaEmptyNote.vue'
import SidebarLibrary from '@/components/editor/SidebarLibrary.vue'
import { EDITOR_KEY, EDITOR_UI_KEY } from '@/components/editor/editorState.js'
import { t } from '@/i18n/index.js'
import { loadSchema } from '@/schema/registry.js'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'

let mounted
afterEach(() => {
  mounted?.unmount()
  loadSchema({})
})

it('renders the lead and the command text as a polite status note', async () => {
  mounted = await mountWithPrimeVue(SchemaEmptyNote)
  const note = mounted.root.querySelector('[role="status"][aria-live="polite"]')
  expect(note).not.toBeNull()
  expect(note.querySelector('b').textContent).toBe(t('ui.no_sections_lead'))
  expect(note.textContent).toContain(t('ui.no_sections_text'))
  expect(note.textContent).toContain('itk:make:section')
  expect(note.textContent).toContain('cache:clear')
  expect(note.textContent).toContain('Quick start')
  expect(note.querySelector('button')).toBeNull()
})

async function mountLibrary(sections, canAdd = true) {
  loadSchema({ sections })
  const pickType = vi.fn()
  mounted = await mountWithPrimeVue({
    setup() {
      provide(EDITOR_KEY, { canAdd, libGrp: '', template: { name: 'T' } })
      provide(EDITOR_UI_KEY, { pickType })
      return () => h(SidebarLibrary)
    },
  })
  expect(mounted.root.querySelectorAll('#sbBody')).toHaveLength(1)
  return { root: mounted.root, pickType }
}

it('replaces the empty library and its tabs with the schema note', async () => {
  const { root } = await mountLibrary([])
  expect(root.querySelector('#sbBody .schema-empty-note')).not.toBeNull()
  expect(root.querySelector('.lib-tabs')).toBeNull()
})

it('keeps the tabs and lets the editor pick a section in a populated library', async () => {
  const { root, pickType } = await mountLibrary([{ key: 'hero', name: 'Hero', group: 'first', fields: [] }])
  expect(root.querySelector('.schema-empty-note')).toBeNull()
  expect(root.querySelector('.lib-tabs')).not.toBeNull()
  root.querySelector('.lib-i').click()
  expect(pickType).toHaveBeenCalledWith('hero')
})

it('keeps the template explanation when adding sections is forbidden', async () => {
  const { root } = await mountLibrary([], false)
  expect(root.querySelector('.schema-empty-note, .lib-tabs')).toBeNull()
  expect(root.querySelector('.sb-help').textContent).toBe(t('editor.lib_no_sections', { name: 'T' }))
})
