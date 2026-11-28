// @vitest-environment jsdom
// D3 of the browser acceptance: on a phone every column of the board has a tab that is whole and one tap away (320 and 375 px): the tabs share the row equally, their label may wrap, nothing is
// nowrap, so the scroll arrow of the Tabs never covers the last one. jsdom has no layout, so the rules are read from the component and the tabs from the real markup.
import { h } from 'vue'
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { resetAll, settle } from '@/test/overlayKit.js'
import { vp } from '@/utils/viewport.js'
import KanbanBoard from './KanbanBoard.vue'

let mounted
afterEach(async () => { await settle(); mounted?.unmount(); mounted = null; await resetAll() })

const source = readFileSync('src/components/ui/KanbanBoard.vue', 'utf8')
const style = source.slice(source.indexOf('<style'))
const block = (selector) => style.split('\n').filter((l) => l.startsWith(selector)).join('\n')

describe('KanbanBoard tabs on a phone', () => {
  it('draws one tab per column, all of them tabs of the same tablist', async () => {
    vp.phone = true
    mounted = await mountWithPrimeVue({
      render: () => h(KanbanBoard, { columns: [{ value: 'new', label: 'New' }, { value: 'work', label: 'In progress' }, { value: 'done', label: 'Closed' }], items: [{ id: 1, s: 'new' }], columnOf: (i) => i.s }),
    })
    await settle()
    const tabs = [...mounted.root.querySelectorAll('[role=tab]')]
    expect(tabs.map((el) => el.querySelector('.kb-tl').textContent.trim())).toEqual(['New', 'In progress', 'Closed'])
    expect(tabs.every((el) => el.classList.contains('kb-tab'))).toBe(true)
  })

  it('lets the tabs share the row (flex 1 1 0), wrap the label and keep a small padding', () => {
    const rule = block('.kb .kb-tabs .p-tablist-tab-list .kb-tab')
    expect(rule).toMatch(/flex:\s*1 1 0/)
    expect(rule).toMatch(/white-space:\s*normal/)
    expect(rule).not.toMatch(/white-space:\s*nowrap/)
    expect(block('.kb-tab {')).toMatch(/padding:\s*0 4px/)
    expect(block('.kb-tab {')).not.toMatch(/white-space:\s*nowrap/)
    expect(block('.kb-tab {')).toMatch(/min-height:\s*44px/)
  })

  it('beats the .p-tab rule of RequestsView (flex:none, nowrap): its selector has more classes', () => {
    const screen = readFileSync('src/views/RequestsView.vue', 'utf8')
    const theirs = screen.match(/\.rq-sheet :deep\(\.p-tab\)\{([^}]*)\}/)
    expect(theirs).not.toBeNull() // the screen styles every tab inside its card, the tabs of the board included
    expect(theirs[1]).toMatch(/flex:none/)
    const classesOf = (selector) => (selector.match(/\.[a-z-]+/g) || []).length
    expect(classesOf('.kb .kb-tabs .p-tablist-tab-list .kb-tab')).toBeGreaterThan(classesOf('.rq-sheet .p-tab'))
  })

  it('stretches the column to the whole width on a phone: .kb-cols aligns to stretch and its direct children (the TabPanel) are 100% wide (D6)', () => {
    const phone = style.match(/@media \(max-width: 767px\) \{ \.kb-cols \{([^}]*)\} \.kb-cols > :deep\(\*\) \{([^}]*)\}/)
    expect(phone).not.toBeNull()
    expect(phone[1]).toMatch(/flex-direction:\s*column/)
    expect(phone[1]).toMatch(/align-items:\s*stretch/)
    expect(phone[2]).toMatch(/width:\s*100%/)
    expect(phone[2]).toMatch(/min-width:\s*0/)
  })
})
