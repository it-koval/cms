// @vitest-environment jsdom
// ListPager over Paginator #container (SPEC 13.3 I13): the props and events are the old ones, the cursor rules are the old ones, the controls are PrimeVue Button and Select.
import { afterEach, describe, expect, it, vi } from 'vitest'
import ListPager from './ListPager.vue'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { resetAll, settle } from '@/test/overlayKit.js'
import { vp } from '@/utils/viewport.js'
import { t } from '@/i18n/index.js'

let mounted
afterEach(async () => { await settle(); mounted?.unmount(); mounted = null; await resetAll() })
async function mount(props, phone = false) {
  vp.phone = phone
  const events = { 'onUpdate:page': vi.fn(), 'onUpdate:perPage': vi.fn() }
  mounted = await mountWithPrimeVue(ListPager, { props: { sizes: [25, 50, 100], ...props, ...events } })
  await settle()
  return { root: mounted.root, ...events }
}
const btn = (root, label) => [...root.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === label)
async function pickSize(root, text) {
  root.querySelector('.lp-s .p-select').click()
  await vi.waitFor(() => expect(document.querySelector('li[role=option]')).not.toBeNull())
  ;[...document.querySelectorAll('li[role=option]')].find((li) => li.textContent.trim() === text).dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }))
  await settle()
}

describe('what is drawn', () => {
  it('nothing when everything fits on one page and the size cannot be reduced', async () => {
    const { root } = await mount({ page: 1, perPage: 25, total: 20 })
    expect(root.querySelector('.lp')).toBeNull()
  })

  it('the size stays reachable on one page when it can be reduced (a Select, no page buttons)', async () => {
    const { root, 'onUpdate:perPage': onSize } = await mount({ page: 1, perPage: 50, total: 40 })
    expect(root.querySelector('.lp')).not.toBeNull()
    expect(root.querySelector('.lp-nav')).toBeNull()
    expect(root.querySelector('.lp-n').getAttribute('role')).toBe('status')
    await pickSize(root, '25')
    expect(onSize).toHaveBeenCalledExactlyOnceWith(25)
  })

  it('picking the size that is already set emits nothing', async () => {
    const { root, 'onUpdate:perPage': onSize } = await mount({ page: 1, perPage: 50, total: 120 })
    await pickSize(root, '50')
    expect(onSize).not.toHaveBeenCalled()
  })

  it('the page numbers: the first, the last and the neighbours of the current one, the current one marked', async () => {
    const { root } = await mount({ page: 6, perPage: 25, total: 25 * 20 })
    const labels = [...root.querySelectorAll('.lp-b')].map((b) => b.textContent.trim())
    expect(labels).toEqual(['1', '5', '6', '7', '20'])
    expect(root.querySelector('.lp-b[aria-current=page]').textContent.trim()).toBe('6')
    expect(root.querySelector('.lp-gap')).not.toBeNull()
  })

  it('a phone shows «page X of Y» instead of the numbers', async () => {
    const { root } = await mount({ page: 2, perPage: 25, total: 100 }, true)
    expect(root.querySelector('.lp-b')).toBeNull()
    expect(root.querySelector('.lp-cur').textContent).toContain('2')
  })
})

describe('moving between pages', () => {
  it('Next and Previous emit the neighbour page; the number of a page emits it', async () => {
    const { root, 'onUpdate:page': onPage } = await mount({ page: 3, perPage: 25, total: 250 })
    btn(root, t('collections.lp_next')).click()
    expect(onPage).toHaveBeenLastCalledWith(4)
    btn(root, t('collections.lp_prev')).click()
    expect(onPage).toHaveBeenLastCalledWith(2)
    btn(root, t('collections.lp_page', { page: 10 })).click()
    expect(onPage).toHaveBeenLastCalledWith(10)
  })

  it('on the first page Previous is off; on the last page Next is off', async () => {
    const first = await mount({ page: 1, perPage: 25, total: 100 })
    expect(btn(first.root, t('collections.lp_prev')).disabled).toBe(true)
    expect(btn(first.root, t('collections.lp_next')).disabled).toBe(false)
    mounted.unmount()
    const last = await mount({ page: 4, perPage: 25, total: 100 })
    expect(btn(last.root, t('collections.lp_next')).disabled).toBe(true)
  })

  it('with cursors: Previous needs previousCursor, Next needs nextCursor, the neighbouring numbers follow them', async () => {
    const { root, 'onUpdate:page': onPage } = await mount({ page: 2, perPage: 25, total: 100, cursors: { nextCursor: 'n', previousCursor: null } })
    expect(btn(root, t('collections.lp_prev')).disabled).toBe(true) // page 2 but no way back by a cursor
    expect(btn(root, t('collections.lp_page', { page: 1 })).disabled).toBe(true)
    expect(btn(root, t('collections.lp_next')).disabled).toBe(false)
    btn(root, t('collections.lp_prev')).click()
    expect(onPage).not.toHaveBeenCalled()
    mounted.unmount()
    const noNext = await mount({ page: 2, perPage: 25, total: 100, cursors: { nextCursor: null, previousCursor: 'p' } })
    expect(btn(noNext.root, t('collections.lp_next')).disabled).toBe(true)
    expect(btn(noNext.root, t('collections.lp_prev')).disabled).toBe(false)
  })

  it('while busy nothing moves', async () => {
    const { root, 'onUpdate:page': onPage } = await mount({ page: 2, perPage: 25, total: 100, busy: true })
    expect(btn(root, t('collections.lp_next')).disabled).toBe(true)
    btn(root, t('collections.lp_next')).click()
    expect(onPage).not.toHaveBeenCalled()
  })
})
