// @vitest-environment jsdom
// SPEC Т8 (I12): a DataTable from 768 px, a DataView list of cards on a phone; one of them in the DOM. Real PrimeVue DataTable and DataView.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import Column from 'primevue/column'
import AdaptiveTable from './AdaptiveTable.vue'
import { vp } from '@/utils/viewport.js'
import { mountRender, resetAll, settle } from '@/test/overlayKit.js'

let mounted
afterEach(async () => { mounted?.unmount(); mounted = null; await resetAll() })

const rows = [{ id: 'a', name: 'Alpha', status: 'x' }, { id: 'b', name: 'Beta', status: 'y' }, { id: 3, name: 'Gamma', status: 'z' }]

async function mount({ phone, value = rows, attrs = {}, empty = true } = {}) {
  vp.phone = phone
  const slots = {
    default: () => [h(Column, { field: 'name', header: 'Name' }), h(Column, { field: 'status', header: 'Status' })],
    card: ({ data, index }) => [h('b', { class: 'nm' }, data.name), h('i', { class: 'ix' }, String(index))],
  }
  if (empty) slots.empty = () => h('p', { class: 'none' }, 'Nothing here')
  mounted = await mountRender(() => h(AdaptiveTable, { value, dataKey: 'id', ...attrs }, slots), { overlays: false })
  await settle()
  return mounted.root
}

describe('on a phone (vp.phone = true)', () => {
  it('draws one card per item, in the order of the value, and no table', async () => {
    const root = await mount({ phone: true })
    expect(root.querySelector('table')).toBeNull()
    expect(root.querySelector('.p-datatable')).toBeNull()
    const cards = [...root.querySelectorAll('ul.at-list[role=list] > li.at-card')]
    expect(cards).toHaveLength(3)
    expect(cards.map((c) => c.querySelector('.nm').textContent)).toEqual(['Alpha', 'Beta', 'Gamma'])
    expect(cards.map((c) => c.querySelector('.ix').textContent)).toEqual(['0', '1', '2']) // the card slot gets data and index
  })

  it('an empty value draws the #empty slot and no list items', async () => {
    const root = await mount({ phone: true, value: [] })
    expect(root.querySelector('.none')?.textContent).toBe('Nothing here')
    expect(root.querySelectorAll('li.at-card')).toHaveLength(0)
  })

  it('keeps the class and style of the caller on the list root', async () => {
    const root = await mount({ phone: true, attrs: { class: 'my-list', style: { maxWidth: '300px' } } })
    const list = root.querySelector('.p-dataview')
    expect(list.classList.contains('my-list')).toBe(true)
    expect(list.style.maxWidth).toBe('300px')
  })

  it('works without an #empty slot', async () => {
    const root = await mount({ phone: true, value: [], empty: false })
    expect(root.querySelector('.none')).toBeNull()
  })
})

describe('from 768 px (vp.phone = false)', () => {
  it('draws the DataTable with the columns of the default slot, one row per item, no card list', async () => {
    const root = await mount({ phone: false })
    expect(root.querySelector('.p-dataview')).toBeNull()
    expect(root.querySelector('ul.at-list')).toBeNull()
    expect([...root.querySelectorAll('thead th')].map((th) => th.textContent.trim())).toEqual(['Name', 'Status'])
    expect([...root.querySelectorAll('tbody tr td:first-child')].map((td) => td.textContent.trim())).toEqual(['Alpha', 'Beta', 'Gamma'])
  })

  it('an empty value draws the #empty slot in the table', async () => {
    const root = await mount({ phone: false, value: [] })
    expect(root.querySelector('tbody .none')?.textContent).toBe('Nothing here')
  })

  it('passes the other attributes and events to the DataTable (rowClass, row-click)', async () => {
    const onRowClick = vi.fn()
    const root = await mount({ phone: false, attrs: { rowClass: (row) => `r-${row.id}`, onRowClick } })
    expect(root.querySelector('tbody tr.r-a')).not.toBeNull()
    root.querySelector('tbody tr.r-b').click()
    await settle()
    expect(onRowClick).toHaveBeenCalledTimes(1)
    expect(onRowClick.mock.calls[0][0].data.id).toBe('b')
  })
})

it('switching the viewport redraws the other branch: only one of the two is ever in the DOM', async () => {
  const root = await mount({ phone: false })
  expect(root.querySelector('table')).not.toBeNull()
  vp.phone = true
  await settle()
  expect(root.querySelector('table')).toBeNull()
  expect(root.querySelectorAll('li.at-card')).toHaveLength(3)
  vp.phone = false
  await settle()
  expect(root.querySelector('li.at-card')).toBeNull()
  expect(root.querySelector('table')).not.toBeNull()
})
