// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { flushPromises } from '../flush.js'
import { mountProto } from '../testing.js'
import MatrixProto from './MatrixProto.vue'
import PermissionProto from './PermissionProto.vue'
import AdaptiveProto from './AdaptiveProto.vue'

let m
afterEach(() => { m?.unmount(); m = null })
const items = [{ id: 1, title: 'A', status: 'x' }, { id: 2, title: 'B', status: 'y' }]

describe('P5a MatrixView', () => {
  it('renders dynamic columns with fields in the header', async () => {
    m = await mountProto(MatrixProto, { props: { colCount: 6 } })
    await flushPromises()
    expect(m.el.querySelectorAll('thead input[id^="mx-tn-"]').length).toBe(6)
    expect(m.el.querySelectorAll('thead input[id^="mx-tp-"]').length).toBe(6)
    expect(m.el.querySelector('input#mx-tn-c3').tagName).toBe('INPUT')
  })

  it('frozen first column and role=rowheader on body cells', async () => {
    m = await mountProto(MatrixProto)
    await flushPromises()
    expect(m.el.querySelectorAll('tbody td[data-p-frozen-column="true"]').length).toBeGreaterThan(0)
    const headers = m.el.querySelectorAll('tbody td[role="rowheader"]')
    expect(headers.length).toBe(5)
    expect([...headers].every((td) => td.getAttribute('data-p-frozen-column') === 'true')).toBe(true)
  })

  it('ids land on native elements (focus tracking by getElementById)', async () => {
    m = await mountProto(MatrixProto)
    await flushPromises()
    expect(m.el.querySelector('#mx-p-c1').tagName).toBe('INPUT')
    expect(m.el.querySelector('#mx-c-c1-r1').tagName).toBe('INPUT')
  })

  it('inert is passed to the root', async () => {
    m = await mountProto(MatrixProto, { props: { inert: true } })
    await flushPromises()
    expect(m.el.querySelector('.p-datatable').hasAttribute('inert')).toBe(true)
  })

  it('changed cell class is set in #body and cleared after revert', async () => {
    m = await mountProto(MatrixProto)
    await flushPromises()
    m.el.querySelector('#mx-c-c1-r1').click()
    await nextTick()
    expect(m.el.querySelectorAll('.mxp-cell.chg').length).toBe(1)
    m.el.querySelector('[data-testid="revert"]').click()
    await nextTick()
    expect(m.el.querySelectorAll('.mxp-cell.chg').length).toBe(0)
  })

  it('adding and deleting a column updates the header fields', async () => {
    m = await mountProto(MatrixProto, { props: { colCount: 2 } })
    await flushPromises()
    m.el.querySelector('[data-testid="add-col"]').click()
    await nextTick()
    expect(m.el.querySelectorAll('thead input[id^="mx-tn-"]').length).toBe(3)
    m.el.querySelector('[aria-label="Delete c1"]').click()
    await nextTick()
    expect(m.el.querySelectorAll('thead input[id^="mx-tn-"]').length).toBe(2)
  })

  it('no positive tabindex: Tab order is DOM order, no trap', async () => {
    m = await mountProto(MatrixProto)
    await flushPromises()
    const bad = [...m.el.querySelectorAll('[tabindex]')].filter((n) => Number(n.getAttribute('tabindex')) > 0)
    expect(bad.length).toBe(0)
    expect(m.el.querySelectorAll('input, button').length).toBeGreaterThan(30)
  })
})

describe('P5b PermissionMatrix', () => {
  it('row groups as subheader rows and an expansion row', async () => {
    m = await mountProto(PermissionProto)
    await flushPromises()
    expect([...m.el.querySelectorAll('tbody tr')].filter((tr) => tr.querySelector('.pmp-g')).length).toBe(2)
    expect(m.el.querySelectorAll('.pmp-sc').length).toBe(1)
  })

  it('what DataTable does not give: th scope=row and tbody per group', async () => {
    m = await mountProto(PermissionProto)
    await flushPromises()
    expect(m.el.querySelectorAll('tbody th[scope="row"]').length).toBe(0)
    expect(m.el.querySelectorAll('tbody').length).toBe(1)
    expect(m.el.querySelectorAll('tbody td[role="rowheader"]').length).toBe(4)
  })

  it('group header cell spans all columns via pt (default is columns-1, a PrimeVue quirk)', async () => {
    m = await mountProto(PermissionProto)
    await flushPromises()
    expect(m.el.querySelector('.pmp-g').closest('td').getAttribute('colspan')).toBe('5')
  })

  it('expansion row cell spans all columns by default', async () => {
    m = await mountProto(PermissionProto)
    await flushPromises()
    expect(m.el.querySelector('.pmp-sc').closest('td').getAttribute('colspan')).toBe('5')
  })

  it('checkboxes toggle', async () => {
    m = await mountProto(PermissionProto)
    await flushPromises()
    expect(m.el.querySelector('#pm-media-view').checked).toBe(false)
    m.el.querySelector('#pm-media-view').click()
    await nextTick()
    expect(m.el.querySelector('#pm-media-view').checked).toBe(true)
  })
})

describe('P5c AdaptiveTable', () => {
  it('phone: only DataView list with ul[role=list] and li.at-card, no table', async () => {
    m = await mountProto(AdaptiveProto, { props: { phone: true, items } })
    await flushPromises()
    expect(m.el.querySelector('table')).toBeNull()
    expect(m.el.querySelector('ul.at-list[role="list"]')).not.toBeNull()
    expect(m.el.querySelectorAll('li.at-card').length).toBe(2)
  })

  it('wide: only DataTable', async () => {
    m = await mountProto(AdaptiveProto, { props: { phone: false, items } })
    await flushPromises()
    expect(m.el.querySelector('.p-dataview')).toBeNull()
    expect(m.el.querySelectorAll('tbody tr').length).toBe(2)
  })

  it('empty slot works in both layouts', async () => {
    m = await mountProto(AdaptiveProto, { props: { phone: true, items: [] } })
    await flushPromises()
    expect(m.el.querySelector('.at-empty')).not.toBeNull()
    m.unmount()
    m = await mountProto(AdaptiveProto, { props: { phone: false, items: [] } })
    await flushPromises()
    expect(m.el.querySelector('.at-empty')).not.toBeNull()
  })
})
