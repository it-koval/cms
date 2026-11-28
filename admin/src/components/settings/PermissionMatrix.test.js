// @vitest-environment jsdom
// The permission matrix stays a native <table> (SPEC 13.3 И18) with Checkbox, RadioButton and ToggleButton of PrimeVue inside.
import { reactive } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import PermissionMatrix from './PermissionMatrix.vue'
import { loadSchema } from '@/schema/registry.js'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { settle } from '@/components/form/fieldTestKit.js'
import { t } from '@/i18n/index.js'

const me = vi.hoisted(() => ({ perms: {} }))
vi.mock('@/stores/app.js', () => ({ app: { user: me } }))

const AREAS = [
  { key: 'pages', group: 'content', label: 'Pages', actions: ['view', 'edit', 'publish', 'delete'], scope: 'templates' },
  { key: 'requests', group: 'data', label: 'Requests', actions: ['view', 'edit'] },
]
let m
beforeEach(() => {
  me.perms = { pages: ['view', 'edit', 'publish', 'delete'], requests: ['view', 'edit'] }
  loadSchema({ templates: [{ key: 'home', name: 'Home', core: true }, { key: 'blog', name: 'Blog', core: false }], permissionAreas: AREAS })
})
afterEach(() => { m?.unmount(); m = null })
async function mount(props = {}) {
  const p = reactive({ areas: AREAS, perms: {}, templates: null, 'onUpdate:perms': (v) => { p.perms = v }, 'onUpdate:templates': (v) => { p.templates = v }, ...props })
  m = await mountWithPrimeVue(PermissionMatrix, { props: p })
  await settle()
  return p
}
const box = (area, action) => document.getElementById(`pm-${area}-${action}`)
const click = async (el) => { el.click(); await settle() }

describe('PermissionMatrix', () => {
  it('stays a table: one native <table>, a row header per area, a Checkbox with its own name in every cell', async () => {
    await mount()
    expect(m.root.querySelectorAll('table')).toHaveLength(1)
    expect(m.root.querySelectorAll('th[scope=row]')).toHaveLength(2)
    expect(m.root.querySelectorAll('.p-datatable')).toHaveLength(0)
    expect(box('pages', 'edit').getAttribute('aria-label')).toBe(t('people.matrix_box', { action: t('core.perm_edit'), area: 'Pages' }))
    expect(box('requests', 'publish')).toBeNull() // an action the area does not have is a dash, not a box
  })

  it('ticking «Править» pulls «Смотреть» in; clearing «Смотреть» takes «Править» away', async () => {
    const p = await mount()
    await click(box('pages', 'edit'))
    expect(p.perms.pages).toEqual(['view', 'edit'])
    expect(box('pages', 'view').checked).toBe(true)
    await click(box('pages', 'view'))
    expect(p.perms.pages).toBeUndefined()
    expect(box('pages', 'edit').checked).toBe(false)
  })

  it('a right the person at the screen does not have is locked with the reason, unless the role holds it already (keep)', async () => {
    me.perms = { pages: ['view'], requests: ['view'] }
    await mount({ keep: { requests: ['view', 'edit'] } })
    expect(box('pages', 'edit').disabled).toBe(true)
    expect(box('pages', 'edit').getAttribute('aria-label')).toBe(t('people.matrix_box_locked', { action: t('core.perm_edit'), area: 'Pages' }))
    expect(box('pages', 'view').disabled).toBe(false)
    expect(box('requests', 'edit').disabled).toBe(false) // kept by the role: it can be cleared and ticked again
  })

  it('the template scope: radios «Все шаблоны / Некоторые», one pill per template, the error under the group', async () => {
    const p = await mount({ perms: { pages: ['view'] }, articleTemplates: ['blog'] })
    const all = document.getElementById('pm-scope-all')
    const some = document.getElementById('pm-scope-some')
    expect(all.checked).toBe(true)
    expect(m.root.querySelector('fieldset')).toBeTruthy()
    await click(some)
    expect(p.templates).toEqual(['blog'])
    const pills = [...m.root.querySelectorAll('.pm-tpl')]
    expect(pills.map((b) => b.textContent.trim())).toEqual(['Home', 'Blog'])
    expect(pills.map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'true'])
    await click(pills[0])
    expect(p.templates).toEqual(['blog', 'home'])
    await click(m.root.querySelectorAll('.pm-tpl')[1])
    await click(m.root.querySelectorAll('.pm-tpl')[0])
    expect(p.templates).toEqual([])
    p.templateError = 'Pick a template'
    await settle()
    expect(m.root.querySelector('.err').textContent).toContain('Pick a template')
    await click(all)
    expect(p.templates).toBeNull()
  })

  it('a built-in role is shown as marks, with no controls', async () => {
    await mount({ perms: { pages: ['view'] }, readonly: true })
    expect(m.root.querySelectorAll('input')).toHaveLength(0)
    expect(m.root.querySelectorAll('.pm-mark.on')).toHaveLength(1)
  })
})
