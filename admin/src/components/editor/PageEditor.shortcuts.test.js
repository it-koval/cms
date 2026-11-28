// @vitest-environment jsdom
// The real editor history stays untouched by shortcuts from a plugin dialog, but its modeless sidebar does not block them.
import { h, nextTick } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { openDialog, resetDialogs, setUiLoader } from '@/plugins/dialogs.js'
import PluginDialogFrame from '@/components/ui/PluginDialogFrame.vue'
import PluginDialogHost from '@/components/ui/PluginDialogHost.vue'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { resetAll } from '@/test/overlayKit.js'
import { setLanguages } from '@/utils/locales.js'
import PageEditor from './PageEditor.vue'

vi.mock('@/api/index.js', () => ({
  api: { pages: {
    getDraft: async () => ({ translated: true, locales: {}, shell: { id: 'p1', template: '' }, published: null,
      page: { id: 'p1', title: 'Page', template: '', version: 'v1', fields: {}, sections: [{ id: 's1', type: 'text', hidden: false, data: { body: 'Draft' } }] },
    }),
    list: async () => [],
    saveDraft: async () => ({ version: 'v2' }),
  } },
  isConflict: () => false,
  whileClosing: (run) => run(),
}))
vi.mock('@/stores/app.js', () => ({ app: { locale: 'en', user: null }, can: () => true }))
vi.mock('./EditorTopBar.vue', async () => {
  const { h, inject } = await import('vue')
  const { EDITOR_KEY } = await import('./editorState.js')
  return { default: {
    setup() {
      const ed = inject(EDITOR_KEY)
      return () => [
        h('button', { id: 'change-draft', onClick: () => ed.toggleHide('s1') }, 'Change draft'),
        h('output', { id: 'draft-section' }, ed.sections[0].hidden ? 'hidden' : 'shown'),
      ]
    },
  } }
})
vi.mock('./PreviewFrame.vue', () => ({ default: { render: () => null } }))
vi.mock('./PageSettingsModal.vue', () => ({ default: { render: () => null } }))
vi.mock('./SidebarOutline.vue', () => ({ default: { render: () => h('button', { id: 'sidebar-action' }, 'Sidebar action') } }))
vi.mock('./SidebarLibrary.vue', () => ({ default: { render: () => null } }))
vi.mock('./SidebarForm.vue', () => ({ default: { render: () => null } }))
vi.mock('./SidebarTemplate.vue', () => ({ default: { render: () => null } }))
vi.mock('./SidebarTools.vue', () => ({ default: { render: () => null } }))

let mounted
beforeEach(() => {
  localStorage.setItem('itk-sb', '1')
  setLanguages({ main: 'en', list: [{ code: 'en' }] })
  setUiLoader(async () => [{ Button, Dialog }, { default: PluginDialogFrame }])
})
afterEach(async () => {
  mounted?.unmount()
  mounted = null
  resetDialogs()
  localStorage.removeItem('itk-sb')
  await resetAll()
})

async function mountEditor() {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:pathMatch(.*)*', component: { render: () => null } }] })
  await router.push('/pages/p1')
  mounted = await mountWithPrimeVue({ render: () => [h(PageEditor, { pageId: 'p1', locale: 'en' }), h(PluginDialogHost)] }, { global: { router } })
  await vi.waitFor(() => expect(document.querySelector('#draft-section')?.textContent).toBe('shown'))
  document.querySelector('#change-draft').click()
  await nextTick()
  expect(draft()).toBe('hidden')
}

const draft = () => document.querySelector('#draft-section').textContent
function shortcut(target, key, modifier, shiftKey = false) {
  target.dispatchEvent(new KeyboardEvent('keydown', { key, [modifier]: true, shiftKey, bubbles: true, cancelable: true }))
}
const keys = [
  { key: 'z', redo: false }, { key: '\u044f', redo: false },
  { key: 'y', redo: true }, { key: '\u043d', redo: true },
  { key: 'z', shiftKey: true, redo: true }, { key: '\u044f', shiftKey: true, redo: true },
]
const shortcuts = ['ctrlKey', 'metaKey'].flatMap((modifier) => keys.map((keys) => ({ ...keys, modifier })))

it.each(shortcuts)('does not change the draft under a plugin dialog ($modifier + $key, shift=$shiftKey)', async ({ key, modifier, shiftKey, redo }) => {
  await mountEditor()
  const editorButton = document.querySelector('#change-draft')
  if (redo) {
    shortcut(editorButton, 'z', modifier)
    await nextTick()
    expect(draft()).toBe('shown')
  }
  const answer = openDialog({ render: () => h('button', { id: 'plugin-action' }, 'Plugin action') }, { title: 'Plugin window' })
  const button = await vi.waitFor(() => {
    const element = document.querySelector('[role="dialog"] #plugin-action')
    expect(element).toBeTruthy()
    return element
  })
  button.focus()
  expect(document.activeElement).toBe(button)
  const before = draft()
  shortcut(button, key, modifier, shiftKey)
  await nextTick()
  expect(draft()).toBe(before)
  document.querySelector('.itk-plugin-dialog .p-dialog-footer button').click()
  await expect(answer).resolves.toEqual({ status: 'cancelled', reason: 'close' })
})

it.each(['ctrlKey', 'metaKey'])('keeps undo and redo working with the modeless sidebar open (%s)', async (modifier) => {
  await mountEditor()
  const button = await vi.waitFor(() => {
    const element = document.querySelector('.itk-ed-sb #sidebar-action')
    expect(element).toBeTruthy()
    return element
  })
  button.focus()
  for (const { key, shiftKey, redo } of keys) {
    if (redo && draft() === 'hidden') shortcut(button, 'z', modifier)
    if (!redo && draft() === 'shown') shortcut(button, 'y', modifier)
    shortcut(button, key, modifier, shiftKey)
    await nextTick()
    expect(draft()).toBe(redo ? 'hidden' : 'shown')
  }
})
