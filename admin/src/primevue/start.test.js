// @vitest-environment jsdom
// SPEC 2.2: both mount points of the admin call installPrimeVue before they mount.
import { beforeEach, describe, expect, it, vi } from 'vitest'

const calls = []
const state = { enrol: false }

vi.mock('vue', () => ({
  createApp: vi.fn((root) => {
    const app = { root, config: {}, use: vi.fn(() => app), mount: vi.fn((target) => calls.push(`mount ${root.name} ${target}`)) }
    return app
  }),
}))
vi.mock('./install.js', () => ({ installPrimeVue: vi.fn(async (app) => { calls.push(`install ${app.root.name}`) }) }))
vi.mock('../App.vue', () => ({ default: { name: 'App' } }))
vi.mock('../views/TwoFactorEnrol.vue', () => ({ default: { name: 'TwoFactorEnrol' } }))
vi.mock('../router/index.js', () => ({ router: { name: 'router' } }))
vi.mock('../utils/loadFailure.js', () => ({ reportFailure: vi.fn() }))
vi.mock('../stores/app.js', () => ({ initApp: vi.fn(async () => {}) }))
vi.mock('../plugins/registry.js', () => ({ installPlugins: vi.fn() }))
vi.mock('../plugins/scripts.js', () => ({ loadPluginScripts: vi.fn(async () => {}) }))
vi.mock('@/api/http.js', () => ({ boot: () => ({ user: { twoFactor: { enrol: state.enrol } } }) }))

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

beforeEach(() => { calls.length = 0 })

describe('start()', () => {
  it('the screen of the compulsory 2FA enrolment: PrimeVue is installed on its app, then it is mounted', async () => {
    state.enrol = true
    const { start } = await import('../start.js')
    await start()
    expect(calls).toEqual(['install TwoFactorEnrol', 'mount TwoFactorEnrol #app'])
  })

  it('the main app: PrimeVue is installed after the router is used, before the app is mounted', async () => {
    state.enrol = false
    const { start } = await import('../start.js')
    await start()
    await settle()
    expect(calls).toEqual(['install App', 'mount App #app'])
    const { createApp } = await import('vue')
    const main = createApp.mock.results.at(-1).value
    expect(main.use).toHaveBeenCalledWith({ name: 'router' })
  })
})
