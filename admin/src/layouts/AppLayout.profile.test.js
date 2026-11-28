// @vitest-environment jsdom
// «Мой профиль» is a lazy chunk (SPEC 13.7): the real dialog is fetched on the first click and opens; a chunk that fails to load gives a toast, no dialog, and the next click tries again.
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import AppLayout from './AppLayout.vue'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { resetLayers } from '@/components/ui/overlayStack.js'
import { settle } from '@/components/form/fieldTestKit.js'
import { app } from '@/stores/app.js'
import { vp } from '@/utils/viewport.js'
import { toastState } from '@/components/ui/useToast.js'
import { t } from '@/i18n/index.js'

const state = vi.hoisted(() => ({ fail: false, loads: 0 }))
vi.mock('@/api/index.js', async (original) => {
  const real = await original()
  return { ...real, api: { ...real.api, users: { update: vi.fn(), changePassword: vi.fn() } } }
})
vi.mock('@/components/profile/TwoFactorPanel.vue', () => ({ __esModule: true, default: { render: () => null } }))
vi.mock('@/components/profile/MyTokens.vue', () => ({ __esModule: true, default: { render: () => null } }))
// the dialog module itself is real; while a test says the chunk is lost, the import rejects (what Vite's «Failed to fetch dynamically imported module» is).
// The failing test runs first in this file, so the recovery in it is the first successful load of the module.
vi.mock('@/components/ui/ProfileDialog.vue', async (original) => {
  state.loads += 1
  if (state.fail) throw new Error('Failed to fetch dynamically imported module')
  return original()
})

let m
const mountLayout = async () => {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }] })
  router.push('/'); await router.isReady()
  m = await mountWithPrimeVue(AppLayout, { overlays: true, global: { router } })
  await settle()
}
const openProfile = async () => { document.querySelector('button.who').click(); await settle() }
const field = () => vi.waitFor(() => expect(document.getElementById('pf-name')).not.toBeNull())
beforeEach(() => {
  state.fail = false; state.loads = 0
  vp.compact = false
  Object.assign(app, { user: { id: 'one', name: 'Original', email: 'old@example.test', roleName: 'Editor', rights: [] }, ready: true })
  toastState.items = []
})
afterEach(() => { m?.unmount(); m = null; resetLayers() })

it('a chunk that does not load: an error toast, no dialog, and the next click asks for the chunk again', async () => {
  state.fail = true
  await mountLayout()
  await openProfile()
  await vi.waitFor(() => expect(toastState.items).toHaveLength(1))
  await settle()
  expect(document.getElementById('pf-name')).toBeNull()
  expect(toastState.items.map((x) => [x.message, x.err])).toEqual([[t('core.profile_load_failed'), true]])
  state.fail = false
  await openProfile(); await field() // the second click asks for the chunk again and gets it, without a reload
  expect(state.loads).toBe(2)
  expect(toastState.items).toHaveLength(1)
})

it('the first click on «Мой профиль» loads the real dialog and opens it', async () => {
  await mountLayout()
  expect(document.getElementById('pf-name')).toBeNull() // not mounted before the click
  await openProfile(); await field()
  expect(document.getElementById('pf-name').value).toBe('Original')
  expect(toastState.items).toHaveLength(0)
})
