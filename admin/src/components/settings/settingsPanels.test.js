// @vitest-environment jsdom
// The panels of the settings on PrimeVue (SPEC 4.9): one Escape closes one layer, the buttons that change things are not drawn without the right, the switches and the one-shot picker
// take back what was refused, a list is cards on a phone. Real components with the plugin of the app, the API and the router are doubles.
import { reactive } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import UserDrawer from './UserDrawer.vue'
import MenuAreaDialog from './MenuAreaDialog.vue'
import OneTimePasswordDialog from './OneTimePasswordDialog.vue'
import RolesPanel from './RolesPanel.vue'
import RedirectsPanel from './RedirectsPanel.vue'
import McpPanel from './McpPanel.vue'
import MailPanel from './MailPanel.vue'
import UsersPanel from './UsersPanel.vue'
import MenusEditor from './MenusEditor.vue'
import ChatRoutesTable from './ChatRoutesTable.vue'
import { app } from '@/stores/app.js'
import { vp } from '@/utils/viewport.js'
import { loadSchema } from '@/schema/registry.js'
import { toastState } from '@/components/ui/useToast.js'
import { resetLayers } from '@/components/ui/overlayStack.js'
import { mountWithPrimeVue, resetOverlays } from '@/test/mountWithPrimeVue.js'
import { pickOption, settle, typeInto } from '@/components/form/fieldTestKit.js'
import { t } from '@/i18n/index.js'

const mocks = vi.hoisted(() => ({
  users: { list: vi.fn(), listRoles: vi.fn(), mailReady: vi.fn(), updateRole: vi.fn(), update: vi.fn() },
  mcp: { get: vi.fn(), revoke: vi.fn() },
  mail: { get: vi.fn() },
  settings: { listRedirects: vi.fn(), createRedirect: vi.fn(), getMenus: vi.fn() },
  pages: { list: vi.fn() },
  site: { currentSiteSync: () => ({}) },
}))
vi.mock('vue-router', () => ({ useRouter: () => ({ afterEach: () => () => {} }), onBeforeRouteLeave: vi.fn(), onBeforeRouteUpdate: vi.fn() }))
vi.mock('@/api/index.js', () => ({ api: mocks }))
vi.mock('@/components/form/usePageOptions.js', async () => {
  const { ref: vueRef } = await import('vue')
  return { usePageOptions: () => vueRef([{ value: '/about', label: 'About' }, { value: '/contact', label: 'Contact' }]) }
})
vi.mock('@/components/ui/SortableTree.vue', () => ({ default: { render: () => null } }))

let m
const later = () => new Promise((resolve) => setTimeout(resolve, 80)) // the leave animation of a Dialog ends on the frames of the page
const escape = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }))
const rights = (perms) => { app.user = { id: 'me', name: 'Me', perms, templates: null } }
const FULL = { 'set:users': ['view', 'edit', 'delete'], 'set:redirects': ['view', 'edit', 'delete'], 'set:mcp': ['view', 'edit'], 'set:mail': ['view', 'edit'], 'set:menus': ['view', 'edit'], pages: ['view'] }
const buttonByText = (root, text) => [...root.querySelectorAll('button')].find((b) => b.textContent.trim() === text)
const ADMIN = { id: 'admin', name: 'Administrator', description: 'Everything', perms: { 'set:users': ['view', 'edit', 'delete'] }, templates: null, builtin: true, preset: 'admin', users: 1, require2fa: false }
const CUSTOM = { id: 'r1', name: 'Custom', description: '', perms: { pages: ['view'] }, templates: null, builtin: false, users: 0, require2fa: false }
const PEOPLE = [
  { id: 'u1', name: 'Anna Admin', email: 'anna@example.test', roleId: 'admin', status: 'active', lastSignIn: null, createdAt: '2026-01-01T00:00:00Z', twoFactor: false },
  { id: 'u2', name: 'Boris Editor', email: 'boris@example.test', roleId: 'r1', status: 'invited', lastSignIn: null, createdAt: '2026-01-02T00:00:00Z', twoFactor: false },
]

beforeEach(() => {
  vi.clearAllMocks()
  vp.phone = false
  rights(FULL)
  loadSchema({ permissionAreas: [{ key: 'pages', group: 'content', label: 'Pages', actions: ['view', 'edit'] }], templates: [] })
  mocks.users.list.mockResolvedValue(PEOPLE)
  mocks.users.listRoles.mockResolvedValue([ADMIN, CUSTOM])
  mocks.users.mailReady.mockResolvedValue({ ready: false })
  mocks.settings.listRedirects.mockResolvedValue([])
  mocks.settings.getMenus.mockResolvedValue({})
  mocks.pages.list.mockResolvedValue([])
  mocks.mail.get.mockResolvedValue({ configured: true, source: 'own', enabled: true, host: 'mail.example.test', port: 587, encryption: 'starttls', username: 'u', fromAddress: 'a@example.test', fromName: '', passwordSet: true })
  mocks.mcp.get.mockResolvedValue({ enabled: true, endpoint: 'https://example.test/mcp', scopes: [{ key: 'read', label: 'Read' }], tools: [], tokens: [{ id: 't1', name: 'Key one', hint: 'abcd', state: 'active', owner: { name: 'Anna', email: 'anna@example.test', blocked: false }, scopes: ['read'], lastUsedAt: null, expiresAt: null }] })
})
afterEach(async () => { m?.unmount(); m = null; vp.phone = false; resetLayers(); await resetOverlays() })

describe('one Escape closes one layer', () => {
  const roleList = [ADMIN, CUSTOM]
  async function drawer() {
    const props = reactive({ user: null, users: PEOPLE, roles: roleList, meId: 'me', lastAdminId: null, canEdit: true, canDelete: true, mailReady: false, onClose: vi.fn(), onChanged: vi.fn() })
    m = await mountWithPrimeVue(UserDrawer, { props, overlays: true })
    props.user = PEOPLE[1]
    await settle()
    return props
  }
  it('UserDrawer with unsaved edits: Escape asks, the next Escape closes the question and NOT the drawer, the answer «close» closes the drawer', async () => {
    const props = await drawer()
    expect(document.querySelector('.p-drawer')).toBeTruthy()
    await typeInto(document.getElementById('ud-name'), 'Boris Changed')
    escape(); await settle()
    expect(document.querySelector('.p-confirmdialog')).toBeTruthy()
    expect(props.onClose).not.toHaveBeenCalled()
    escape(); await settle(); await later()
    expect(document.querySelector('.p-confirmdialog')).toBeNull() // the question went away
    expect(document.querySelector('.p-drawer')).toBeTruthy() // the drawer under it did not
    expect(props.onClose).not.toHaveBeenCalled()
    expect(document.getElementById('ud-name').value).toBe('Boris Changed')
    escape(); await settle(); await later()
    document.querySelector('.p-confirmdialog .p-confirmdialog-accept-button').click() // «close without saving»
    await settle(); await settle()
    expect(props.onClose).toHaveBeenCalledOnce()
  })
  it('UserDrawer without edits closes on one Escape; a click on the mask with edits asks first', async () => {
    const props = await drawer()
    escape(); await settle()
    expect(props.onClose).toHaveBeenCalledOnce()
    props.onClose.mockClear()
    await typeInto(document.getElementById('ud-name'), 'Boris Changed')
    const mask = document.querySelector('.p-drawer-mask')
    mask.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); mask.dispatchEvent(new MouseEvent('mouseup', { bubbles: true })); mask.click()
    await settle()
    expect(props.onClose).not.toHaveBeenCalled()
  })
  it('MenuAreaDialog: Escape closes it; a click on the mask closes it only while nothing is typed', async () => {
    const props = reactive({ open: false, area: null, taken: [], 'onUpdate:open': vi.fn() })
    m = await mountWithPrimeVue(MenuAreaDialog, { props, overlays: true })
    props.open = true
    await settle()
    const mask = () => document.querySelector('.p-dialog-mask')
    const clickMask = () => { mask().dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); mask().dispatchEvent(new MouseEvent('mouseup', { bubbles: true })) }
    await typeInto(document.getElementById('ma-name'), 'Footer')
    clickMask(); await settle()
    expect(props['onUpdate:open']).not.toHaveBeenCalled()
    escape(); await settle()
    expect(props['onUpdate:open']).toHaveBeenCalledWith(false)
    props['onUpdate:open'].mockClear()
    await typeInto(document.getElementById('ma-name'), '')
    clickMask(); await settle()
    expect(props['onUpdate:open']).toHaveBeenCalledWith(false)
  })
  it('OneTimePasswordDialog: Escape closes it, a click on the mask does not (the password is shown once), the copy button copies it', async () => {
    const writeText = vi.fn().mockResolvedValue()
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    Object.defineProperty(window, 'isSecureContext', { configurable: true, value: true })
    const props = reactive({ open: false, name: 'Boris', email: 'boris@example.test', password: 'S3cret-pass', invite: true, 'onUpdate:open': vi.fn() })
    m = await mountWithPrimeVue(OneTimePasswordDialog, { props, overlays: true })
    props.open = true
    await settle()
    const mask = document.querySelector('.p-dialog-mask')
    mask.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); mask.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }))
    await settle()
    expect(props['onUpdate:open']).not.toHaveBeenCalled()
    document.getElementById('otp-copy').click(); await settle()
    expect(writeText).toHaveBeenCalledWith('S3cret-pass')
    expect(toastState.items.some((x) => x.message === t('people.otp_copied'))).toBe(true)
    escape(); await settle()
    expect(props['onUpdate:open']).toHaveBeenCalledWith(false)
  })
})

describe('what the panel took back', () => {
  it('RolesPanel: the 2FA switch of a role stays where it was when the server refuses, and moves when it agrees', async () => {
    m = await mountWithPrimeVue(RolesPanel, { overlays: true })
    await settle(); await settle()
    buttonByText(m.root, 'Custom').click()
    await settle()
    const input = () => document.getElementById('rl-2fa')
    expect(input().checked).toBe(false)
    mocks.users.updateRole.mockRejectedValueOnce(new Error('Refused'))
    input().click(); await settle(); await settle()
    expect(mocks.users.updateRole).toHaveBeenCalledWith('r1', { require2fa: true })
    expect(input().checked).toBe(false)
    expect(input().getAttribute('aria-checked')).toBe('false')
    mocks.users.updateRole.mockResolvedValueOnce({ ...CUSTOM, require2fa: true })
    input().click(); await settle(); await settle()
    expect(input().checked).toBe(true)
    expect(mocks.users.updateRole).toHaveBeenCalledTimes(2)
  })

  it('RedirectsPanel: a chosen page is put into «Куда» and the picker is empty again, so the same page can be chosen once more', async () => {
    m = await mountWithPrimeVue(RedirectsPanel, { overlays: true })
    await settle(); await settle()
    buttonByText(document.body, t('integrations.rd_add_btn')).click()
    await settle()
    const to = () => document.getElementById('rd-to')
    const pick = () => document.getElementById('rd-page')
    await pickOption(pick(), 'About — /about')
    expect(to().value).toBe('/about')
    await settle()
    expect(pick().textContent.trim()).toBe(t('integrations.rd_pick_option'))
    await typeInto(to(), '/elsewhere')
    await pickOption(pick(), 'About — /about')
    expect(to().value).toBe('/about')
  })
})

describe('no right, no button', () => {
  it('McpPanel: no switch and no «Отозвать» without «Править»', async () => {
    rights({ 'set:mcp': ['view'] })
    m = await mountWithPrimeVue(McpPanel)
    await settle(); await settle()
    expect(m.root.textContent).toContain('Key one')
    expect(buttonByText(m.root, t('integrations.mcp_btn_off'))).toBeUndefined()
    expect(buttonByText(m.root, t('integrations.mcp_btn_on'))).toBeUndefined()
    expect(buttonByText(m.root, t('integrations.mcp_revoke_btn'))).toBeUndefined()
    m.unmount(); rights(FULL); m = await mountWithPrimeVue(McpPanel)
    await settle(); await settle()
    expect(buttonByText(m.root, t('integrations.mcp_btn_off'))).toBeTruthy()
    expect(buttonByText(m.root, t('integrations.mcp_revoke_btn'))).toBeTruthy()
  })
  it('McpPanel: «Отозвать» asks first; a refusal does not call the API, an agreement revokes that key', async () => {
    mocks.mcp.revoke.mockResolvedValue({ enabled: true, endpoint: 'https://example.test/mcp', scopes: [], tools: [], tokens: [] })
    m = await mountWithPrimeVue(McpPanel, { overlays: true })
    await settle(); await settle()
    buttonByText(m.root, t('integrations.mcp_revoke_btn')).click(); await settle(); await settle()
    expect(document.querySelector('.p-confirmdialog')).toBeTruthy()
    document.querySelector('.p-confirmdialog .p-confirmdialog-reject-button').click(); await settle(); await later()
    expect(mocks.mcp.revoke).not.toHaveBeenCalled()
    buttonByText(m.root, t('integrations.mcp_revoke_btn')).click(); await settle(); await settle()
    document.querySelector('.p-confirmdialog .p-confirmdialog-accept-button').click(); await settle(); await settle()
    expect(mocks.mcp.revoke).toHaveBeenCalledOnce()
    expect(mocks.mcp.revoke).toHaveBeenCalledWith('t1')
  })
  it('MailPanel: no save, no «Удалить пароль», no test letter without «Править»', async () => {
    rights({ 'set:mail': ['view'] })
    m = await mountWithPrimeVue(MailPanel)
    await settle(); await settle()
    expect(m.root.textContent).toContain(t('integrations.ml_title'))
    expect(buttonByText(m.root, t('integrations.btn_save'))).toBeUndefined()
    expect(buttonByText(m.root, t('integrations.ml_drop_btn'))).toBeUndefined()
    expect(buttonByText(m.root, t('integrations.ml_test_btn'))).toBeUndefined()
  })
  it('RedirectsPanel: no «Добавить» without «Править»', async () => {
    rights({ 'set:redirects': ['view'] })
    m = await mountWithPrimeVue(RedirectsPanel)
    await settle(); await settle()
    expect(buttonByText(m.root, t('integrations.btn_add'))).toBeUndefined()
    expect(buttonByText(m.root, t('integrations.rd_add_btn'))).toBeUndefined()
  })
  it('MenusEditor: no «Добавить область», «Переименовать», «Добавить пункт» without «Править»', async () => {
    const area = { key: 'header', name: 'Header', depth: 1, usedIn: [], usedInAll: false, snippet: "{{ itk_menu('header') }}", counts: {} }
    const props = { modelValue: { header: [] }, saved: { header: [] }, areas: [area] }
    rights({ 'set:menus': ['view'], pages: ['view'] })
    m = await mountWithPrimeVue(MenusEditor, { props })
    await settle(); await settle()
    expect(m.root.textContent).toContain('Header')
    for (const key of ['settings.menus_add_area', 'settings.rename', 'settings.menu_add_item']) expect(buttonByText(m.root, t(key)), key).toBeUndefined()
    m.unmount(); rights(FULL); m = await mountWithPrimeVue(MenusEditor, { props })
    await settle(); await settle()
    for (const key of ['settings.menus_add_area', 'settings.rename', 'settings.menu_add_item']) expect(buttonByText(m.root, t(key)), key).toBeTruthy()
  })
  it('ChatRoutesTable: no «Проверить» buttons when read-only', async () => {
    const props = { id: 'tn', routes: { '*': '-100123' }, saved: {}, forms: [], tableLabel: 'Chats', chatLabel: (f) => f, colLabel: 'Chat', placeholder: '-100', validate: () => '', send: vi.fn(), readonly: false }
    m = await mountWithPrimeVue(ChatRoutesTable, { props })
    await settle()
    expect(buttonByText(m.root, t('settings.notif_test'))).toBeTruthy()
    m.unmount()
    m = await mountWithPrimeVue(ChatRoutesTable, { props: { ...props, readonly: true } })
    await settle()
    expect(buttonByText(m.root, t('settings.notif_test'))).toBeUndefined()
  })
})

describe('lists: a table, or cards on a phone', () => {
  it('UsersPanel: a DataTable from 768 px, a card per person on a phone, the name button opens the person', async () => {
    m = await mountWithPrimeVue(UsersPanel, { overlays: true })
    await settle(); await settle()
    expect(m.root.querySelector('table[aria-label]')).toBeTruthy()
    expect(m.root.querySelectorAll('.at-card')).toHaveLength(0)
    expect(m.root.textContent).toContain('Boris Editor')
    m.unmount()
    vp.phone = true
    m = await mountWithPrimeVue(UsersPanel, { overlays: true })
    await settle(); await settle()
    expect(m.root.querySelector('table')).toBeNull()
    expect(m.root.querySelectorAll('.at-card')).toHaveLength(2)
    const open = [...m.root.querySelectorAll('.at-card button')].find((b) => b.textContent.trim() === 'Boris Editor')
    open.click(); await settle()
    expect(document.querySelector('.p-drawer')).toBeTruthy()
    expect(document.getElementById('ud-email').value).toBe('boris@example.test')
  })
  it('RedirectsPanel on a phone: cards', async () => {
    mocks.settings.listRedirects.mockResolvedValue([{ id: 'r1', from: '/old', to: '/new', code: 301, locale: 'ru', createdAt: '2026-01-01T00:00:00Z' }])
    vp.phone = true
    m = await mountWithPrimeVue(RedirectsPanel, { overlays: true })
    await settle(); await settle()
    expect(m.root.querySelectorAll('.at-card')).toHaveLength(1)
    expect(m.root.textContent).toContain('/old')
  })
})
