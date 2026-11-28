// @vitest-environment jsdom
// P3 (SPEC 1.4.2 U1): the nine items, each on the REAL PrimeVue Tree through ProtoTree.vue, with the data of pages, records of a collection and menus.
import { afterEach, describe, expect, it } from 'vitest'
import { h, nextTick } from 'vue'
import Tree from 'primevue/tree'
import * as T from '@/components/ui/treeOps.js'
import { t } from '@/i18n/index.js'
import { flushPromises } from '../flush.js'
import { mountProto } from '../testing.js'
import { menuItems, pageLocked, pageRule, pageTree, recordTree } from './data.js'
import { content, dragRow, fakeDataTransfer, fire, grip, harness, item, layoutRows, lock, order, row, Y } from './testkit.js'

let mounted
afterEach(async () => {
  await new Promise((resolve) => setTimeout(resolve, 5)) // Tree removes its drag image in a setTimeout
  mounted?.unmount()
  mounted = null
})

async function mount(opts) {
  const api = {}
  mounted = await mountProto(harness({ ...opts, api }))
  await flushPromises()
  return { api, root: mounted.el }
}
const pages = (props = {}, extra = {}) => mount({ nodes: pageTree(), props: { label: (n) => n.title, locked: pageLocked, canDrop: pageRule, ...props }, ...extra })
const menuInput = (n) => h('input', { class: 'menu-input', type: 'text', value: n.label, 'data-for': n._id })
const menu = (props = {}, extra = {}) => mount({
  nodes: menuItems(2), slot: ({ node }) => menuInput(node),
  props: { idKey: '_id', maxDepth: 2, tools: false, foldable: false, label: (n) => n.label, ...props }, ...extra,
})

describe('1. drag by the handle only (rows with inputs)', () => {
  it('the whole row is draggable=false, the handle is draggable=true', async () => {
    const { root } = await menu()
    const contents = [...root.querySelectorAll('[data-pc-section="nodecontent"]')]
    expect(contents.length).toBe(6)
    contents.forEach((el) => expect(el.getAttribute('draggable')).toBe('false'))
    root.querySelectorAll('.pt-grip').forEach((g) => expect(g.getAttribute('draggable')).toBe('true'))
    expect(root.querySelectorAll('.pt-grip').length).toBe(6)
  })

  it('an input in a row stays an ordinary input: typing keys are not taken by Tree (no preventDefault, no selection)', async () => {
    const { root } = await menu()
    const input = root.querySelector('input[data-for="m1"]')
    input.focus()
    for (const [key, code] of [[' ', 'Space'], ['Enter', 'Enter'], ['ArrowDown', 'ArrowDown'], ['ArrowLeft', 'ArrowLeft'], ['a', 'KeyA']]) {
      expect(fire(input, 'keydown', { key, code }).defaultPrevented).toBe(false)
    }
    expect(document.activeElement).toBe(input)
    expect(item(root, 'm1').getAttribute('aria-selected')).toBeNull()
  })

  it('a drag that starts on the handle moves the node; Tree takes it from the bubbling dragstart', async () => {
    const { api, root } = await menu()
    dragRow(root, 'm4', 'm1', 'before')
    await flushPromises()
    expect(api.moves).toHaveLength(1)
    expect(order(root)).toEqual(['m4', 'm1', 'm2', 'm21', 'm22', 'm3'])
  })
})

describe('1b. review: a dragstart that does NOT start on the handle must not move a node', () => {
  // The browser starts a drag by itself on a link (<a href>) and on selected text; such a dragstart bubbles to Tree like the handle's one.
  const linkRow = (n) => h('span', [h('a', { class: 'row-link', href: '#/pages/' + n._id }, n.label), h('input', { class: 'menu-input', type: 'text', value: n.label })])
  async function nonHandleDrag(startSelector) {
    const { api, root } = await menu({}, { slot: ({ node }) => linkRow(node) })
    layoutRows(root)
    const start = row(root, 'm4').querySelector(startSelector)
    const dataTransfer = fakeDataTransfer()
    fire(start, 'dragstart', { dataTransfer })
    fire(content(root, 'm1'), 'dragover', { dataTransfer, clientY: Y.before })
    fire(content(root, 'm1'), 'drop', { dataTransfer, clientY: Y.before })
    fire(start, 'dragend', { dataTransfer })
    await flushPromises()
    return { api, root }
  }
  it('dragstart on a link inside a row, then drop on another row: no move', async () => {
    const { api, root } = await nonHandleDrag('.row-link')
    expect(api.moves).toHaveLength(0)
    expect(order(root)).toEqual(['m1', 'm2', 'm21', 'm22', 'm3', 'm4'])
  })
  it('dragstart on an input inside a row (selected text dragged): no move', async () => {
    const { api } = await nonHandleDrag('.menu-input')
    expect(api.moves).toHaveLength(0)
  })
  it('raw Tree (no wrapper): the same dragstart on a link DOES end in a node-drop with accept (why the wrapper needs its guard)', async () => {
    const events = []
    const value = [{ key: 'a', label: 'A', children: [] }, { key: 'b', label: 'B', children: [] }]
    const Probe = { render: () => h(Tree, { value, draggableNodes: true, droppableNodes: true, validateDrop: true, onNodeDrop: (e) => events.push(e) }, { default: ({ node }) => h('a', { class: 'raw-link', href: '#/' + node.key }, node.label) }) }
    mounted = await mountProto(Probe)
    layoutRows(mounted.el)
    const [link, other] = [mounted.el.querySelector('.raw-link'), mounted.el.querySelectorAll('[data-pc-section="nodecontent"]')[1]]
    const dataTransfer = fakeDataTransfer()
    fire(link, 'dragstart', { dataTransfer })
    fire(other, 'dragover', { dataTransfer, clientY: Y.after })
    fire(other, 'drop', { dataTransfer, clientY: Y.after })
    expect(events.filter((e) => typeof e.accept === 'function')).toHaveLength(1)
  })
  it('control: the same drop after a dragstart on the handle does move (the test can fail)', async () => {
    const { api, root } = await menu({}, { slot: ({ node }) => linkRow(node) })
    dragRow(root, 'm4', 'm1', 'before')
    await flushPromises()
    expect(api.moves).toHaveLength(1)
  })
})

describe('2. before / inside / after = dropPosition -1 / 0 / 1 = treeOps.move', () => {
  const cases = [
    ['5', '2', 'before', null, 1],
    ['5', '2', 'after', null, 2],
    ['2', '5', 'after', null, 4],
    ['2', '5', 'inside', 5, 0],
    ['2', '3', 'inside', 3, 2],
    ['5', '3', 'after', 3, 0], // an open branch: after = its first child
    ['32', '31', 'before', 3, 0],
  ]
  it.each(cases)('page %s dropped %s page %s -> parent %s, index %s', async (drag, drop, where, parentId, index) => {
    const { api, root } = await mount({ nodes: pageTree(), props: { label: (n) => n.title } })
    dragRow(root, drag, drop, where)
    expect(api.moves).toHaveLength(1)
    const m = api.moves[0]
    expect(m.parentId).toBe(parentId)
    expect(m.index).toBe(index)
    expect(m.to).toEqual({ parentId, index })
    const direct = T.move(pageTree(), Number(drag), parentId, index, {})
    expect(m.nodes).toEqual(direct.nodes)
    expect(m.groups).toEqual(T.groupsOf(direct))
    expect(T.payload(m.nodes, m.groups)).toEqual(T.payload(direct.nodes, T.groupsOf(direct)))
    expect(m.id).toBe(Number(drag)) // the id keeps its type (a number stays a number)
    expect(m.node.title).toBeTruthy()
  })

  it('records of a collection (flat list nested by T.nest, string ids) move the same way', async () => {
    const { api, root } = await mount({ nodes: recordTree(), props: { label: (n) => n.title } })
    dragRow(root, 'c6', 'c2', 'inside')
    expect(api.moves[0].to).toEqual({ parentId: 'c2', index: 0 })
    expect(T.find(api.moves[0].nodes, 'c6').parent.id).toBe('c2')
    expect(order(root)).toContain('c6')
  })

  it('dropping a node on itself or on the same place does nothing, silently (like SortableTree)', async () => {
    const { api, root } = await mount({ nodes: pageTree() })
    const over = dragRow(root, '5', '5', 'inside')
    dragRow(root, '31', '32', 'before')
    expect(over.dataTransfer.dropEffect).toBe('none')
    expect(api.moves).toHaveLength(0)
    expect(api.invalids).toHaveLength(0)
  })
})

describe('3. a refusal with a reason: validate-drop, the first node-drop only, accept() never called', () => {
  it('Tree itself: validate-drop emits ONE node-drop with accept; data and the second event wait for accept()', async () => {
    const events = []
    const updates = []
    const value = [{ key: 'a', label: 'A', children: [] }, { key: 'b', label: 'B', children: [] }]
    const Probe = { render: () => h(Tree, { value, draggableNodes: true, droppableNodes: true, validateDrop: true, onNodeDrop: (e) => events.push(e), 'onUpdate:value': (v) => updates.push(v) }) }
    mounted = await mountProto(Probe)
    const root = mounted.el
    layoutRows(root)
    const [a, b] = [...root.querySelectorAll('[data-pc-section="nodecontent"]')]
    const dataTransfer = fakeDataTransfer()
    fire(a, 'dragstart', { dataTransfer })
    fire(b, 'dragover', { dataTransfer, clientY: Y.after })
    fire(b, 'drop', { dataTransfer, clientY: Y.after })
    expect(events).toHaveLength(1)
    expect(typeof events[0].accept).toBe('function')
    expect(events[0]).toMatchObject({ dropPosition: 1 })
    expect(events[0].dragNode.key).toBe('a')
    expect(events[0].dropNode.key).toBe('b')
    expect(updates).toHaveLength(0)
    expect(value.map((n) => n.key)).toEqual(['a', 'b']) // Tree did not touch the data
    events[0].accept()
    expect(events).toHaveLength(2)
    expect(events[1].accept).toBeUndefined() // the second event has no accept
    expect(updates).toHaveLength(1)
  })

  it('ProtoTree handles only the event with accept: one move per drop, the data given to Tree is not changed (apply:false)', async () => {
    const { api, root } = await mount({ nodes: pageTree(), apply: false, props: {} })
    const before = JSON.stringify(api.nodes.value)
    dragRow(root, '5', '2', 'before')
    expect(api.moves).toHaveLength(1)
    expect(JSON.stringify(api.nodes.value)).toBe(before)
    expect(order(root)).toEqual(['1', '2', '3', '31', '32', '4', '41', '42', '5', '6']) // nothing moved without our own new tree
  })

  it('a move that treeOps forbids (into its own branch): no move; Tree itself does not even offer the drop (raw nodes keep its guard) and the reason is under the tree', async () => {
    const { api, root } = await pages()
    layoutRows(root)
    const dt = fakeDataTransfer()
    fire(grip(root, '3'), 'dragstart', { dataTransfer: dt })
    const over = fire(content(root, '31'), 'dragover', { dataTransfer: dt, clientY: Y.inside })
    await nextTick()
    expect(over.dataTransfer.dropEffect).toBe('none')
    expect(root.querySelector('.pt-why').textContent).toContain(t('ui.tree_into_branch'))
    const drop = fire(content(root, '31'), 'drop', { dataTransfer: dt, clientY: Y.inside })
    fire(grip(root, '3'), 'dragend', { dataTransfer: dt })
    expect(drop).toBeTruthy()
    expect(api.moves).toHaveLength(0)
  })

  it('a refusal that reaches the drop (the rule of the screen) is sent as `invalid`; own-branch drops never reach it', async () => {
    const { api, root } = await pages()
    dragRow(root, '3', '3', 'inside')
    dragRow(root, '3', '32', 'before')
    expect(api.moves).toHaveLength(0)
    expect(api.invalids).toHaveLength(0)
  })

  it('the rule of the screen (canDrop) gives its own words', async () => {
    const { api, root } = await pages()
    dragRow(root, '41', '2', 'before')
    expect(api.invalids).toEqual(['An article can only live inside News'])
    expect(api.moves).toHaveLength(0)
  })

  it('the refusal is visible BEFORE the drop: a red mark on the row, dropEffect none, the reason under the tree', async () => {
    const { root } = await pages()
    const over = dragRow(root, '41', '2', 'before', { drop: false })
    expect(over.dataTransfer.dropEffect).toBe('none')
    await flushPromises()
    // the dragend of dragRow cleared the hover again: ask again and look while the drag is on
    layoutRows(root)
    const dt = fakeDataTransfer()
    fire(grip(root, '41'), 'dragstart', { dataTransfer: dt })
    const bad = fire(content(root, '2'), 'dragover', { dataTransfer: dt, clientY: Y.inside })
    await nextTick()
    expect(bad.dataTransfer.dropEffect).toBe('none')
    expect(content(root, '2').getAttribute('data-pt-drop')).toBe('bad')
    expect(item(root, '2').hasAttribute('data-pt-bad')).toBe(true)
    expect(root.querySelector('.pt-why').textContent).toContain('An article can only live inside News')
    // an allowed place: dropEffect move, the mark of the position, no reason
    const good = fire(content(root, '42'), 'dragover', { dataTransfer: dt, clientY: Y.after })
    await nextTick()
    expect(good.dataTransfer.dropEffect).toBe('move')
    expect(content(root, '42').getAttribute('data-pt-drop')).toBe('after')
    expect(content(root, '2').getAttribute('data-pt-drop')).not.toBe('bad')
    expect(root.querySelector('.pt-why')).toBeNull()
    const inside = fire(content(root, '4'), 'dragover', { dataTransfer: dt, clientY: Y.inside })
    await nextTick()
    expect(inside.dataTransfer.dropEffect).toBe('move')
    expect(content(root, '4').getAttribute('data-pt-drop')).toBe('inside')
    fire(grip(root, '41'), 'dragend', { dataTransfer: dt })
    await nextTick()
    expect(root.querySelector('[data-pt-drop], [data-pt-bad]')).toBeNull()
    fire(grip(root, '31'), 'dragstart', { dataTransfer: dt })
    fire(content(root, '5'), 'dragover', { dataTransfer: dt, clientY: Y.before })
    await nextTick()
    expect(content(root, '5').getAttribute('data-pt-drop')).toBe('before')
    fire(grip(root, '31'), 'dragend', { dataTransfer: dt })
  })

})

describe('4. maxDepth (menu: 2 levels)', () => {
  it('a leaf goes inside a top item (level 2)', async () => {
    const { api, root } = await menu()
    dragRow(root, 'm3', 'm1', 'inside')
    expect(api.moves[0].to).toEqual({ parentId: 'm1', index: 0 })
    expect(api.invalids).toHaveLength(0)
  })
  it('a top item with children does not go inside another one (it would take 3 levels)', async () => {
    const { api, root } = await menu()
    dragRow(root, 'm2', 'm1', 'inside')
    expect(api.moves).toHaveLength(0)
    expect(api.invalids).toEqual([t('ui.tree_too_deep', { max: 2 })])
  })
  it('nothing goes inside an item of level 2', async () => {
    const { api, root } = await menu()
    dragRow(root, 'm1', 'm21', 'inside')
    expect(api.invalids).toEqual([t('ui.tree_too_deep', { max: 2 })])
  })
  it('a child may go to the top, between top items, or to another parent', async () => {
    const { api, root } = await menu()
    dragRow(root, 'm21', 'm3', 'after')
    expect(api.moves[0].to).toEqual({ parentId: null, index: 3 })
    dragRow(root, 'm22', 'm4', 'inside')
    expect(api.moves[1].to.parentId).toBe('m4')
  })
  it('the refusal shows before the drop', async () => {
    const { root } = await menu()
    layoutRows(root)
    const dt = fakeDataTransfer()
    fire(grip(root, 'm2'), 'dragstart', { dataTransfer: dt })
    const over = fire(content(root, 'm1'), 'dragover', { dataTransfer: dt, clientY: Y.inside })
    await nextTick()
    expect(over.dataTransfer.dropEffect).toBe('none')
    expect(root.querySelector('.pt-why').textContent).toContain(t('ui.tree_too_deep', { max: 2 }))
  })
})

describe('5. the locked home page', () => {
  it('has no handle and no tools, only a lock with the reason; the others have a handle', async () => {
    const { root } = await pages()
    expect(grip(root, '1')).toBeNull()
    expect(lock(root, '1').getAttribute('title')).toBe('The home page stays first')
    expect(row(root, '1').querySelector('.pt-tools')).toBeNull()
    expect(grip(root, '2')).not.toBeNull()
    expect(lock(root, '6').getAttribute('title')).toBe('You may not edit this page')
  })
  it('Tree itself refuses to start a drag from a node with draggable:false', async () => {
    const { root } = await pages()
    const start = fire(content(root, '1'), 'dragstart', { dataTransfer: fakeDataTransfer() })
    expect(start.defaultPrevented).toBe(true)
  })
  it('the place before and after the home page is nobody\'s: refused with the reason, also before the drop', async () => {
    const { api, root } = await pages()
    dragRow(root, '5', '1', 'before')
    dragRow(root, '5', '1', 'after')
    expect(api.moves).toHaveLength(0)
    expect(api.invalids).toEqual([t('ui.tree_home_first'), t('ui.tree_home_first')])
    layoutRows(root)
    const dt = fakeDataTransfer()
    fire(grip(root, '5'), 'dragstart', { dataTransfer: dt })
    const over = fire(content(root, '1'), 'dragover', { dataTransfer: dt, clientY: Y.before })
    await nextTick()
    expect(over.dataTransfer.dropEffect).toBe('none')
    expect(content(root, '1').getAttribute('data-pt-drop')).toBe('bad')
  })
  it('the home page can still take a child (inside)', async () => {
    const { api, root } = await pages()
    dragRow(root, '5', '1', 'inside')
    expect(api.moves[0].to).toEqual({ parentId: 1, index: 0 })
  })
  it('the keyboard steps of a locked node do nothing', async () => {
    const { api, root } = await pages()
    expect(grip(root, '1')).toBeNull()
    expect(row(root, '1').querySelector('.pt-tools')).toBeNull()
    api.tree.value.reveal(1)
    expect(api.moves).toHaveLength(0)
  })
})

describe('6. Alt + arrows on the handle; the focus stays on the node after a redraw', () => {
  it('Alt+ArrowUp / Down in the same list: moves and the focus is on the same handle', async () => {
    const { api, root } = await pages({ tools: true })
    grip(root, '32').focus()
    const up = fire(grip(root, '32'), 'keydown', { key: 'ArrowUp', code: 'ArrowUp', altKey: true })
    expect(up.defaultPrevented).toBe(true)
    await flushPromises()
    expect(api.moves[0].to).toEqual({ parentId: 3, index: 0 })
    expect(order(root).slice(3, 5)).toEqual(['32', '31'])
    expect(document.activeElement).toBe(grip(root, '32'))
    fire(grip(root, '32'), 'keydown', { key: 'ArrowDown', code: 'ArrowDown', altKey: true })
    await flushPromises()
    expect(order(root).slice(3, 5)).toEqual(['31', '32'])
    expect(document.activeElement).toBe(grip(root, '32'))
  })

  it('Alt+ArrowRight nests into the brother above (the row is drawn again in a new parent), Alt+ArrowLeft takes it out; the focus follows', async () => {
    const { api, root } = await pages()
    grip(root, '5').focus()
    fire(grip(root, '5'), 'keydown', { key: 'ArrowRight', code: 'ArrowRight', altKey: true })
    await flushPromises()
    expect(api.moves[0].to.parentId).toBe(4) // the brother above is News (id 4)
    expect(document.activeElement).toBe(grip(root, '5'))
    fire(grip(root, '5'), 'keydown', { key: 'ArrowLeft', code: 'ArrowLeft', altKey: true })
    await flushPromises()
    expect(api.moves[1].to).toEqual({ parentId: null, index: 4 }) // right after News (the page 5 was its last child)
    expect(document.activeElement).toBe(grip(root, '5'))
  })

  it('the move is announced in the polite live line', async () => {
    const { root } = await pages()
    fire(grip(root, '32'), 'keydown', { key: 'ArrowUp', code: 'ArrowUp', altKey: true })
    await flushPromises()
    const live = root.querySelector('.pt-sr')
    expect(live.getAttribute('aria-live')).toBe('polite')
    expect(live.textContent).toContain('SEO')
  })

  it('a move that is not allowed (a rule) is announced and sent as `invalid`; the focus stays', async () => {
    const { api, root } = await pages()
    grip(root, '41').focus()
    fire(grip(root, '41'), 'keydown', { key: 'ArrowLeft', code: 'ArrowLeft', altKey: true }) // out of News: an article may not be at the top
    await flushPromises()
    expect(api.moves).toHaveLength(0)
    expect(api.invalids).toEqual(['An article can only live inside News'])
    expect(document.activeElement).toBe(grip(root, '41'))
  })

  it('arrows without Alt on the handle are not ours and do not reach Tree (the key stops in the label)', async () => {
    const { api, root } = await pages()
    grip(root, '2').focus()
    const e = fire(grip(root, '2'), 'keydown', { key: 'ArrowDown', code: 'ArrowDown' })
    expect(e.defaultPrevented).toBe(false)
    expect(api.moves).toHaveLength(0)
    expect(document.activeElement).toBe(grip(root, '2'))
  })

  it('Tree keeps its own keyboard: arrows move between rows, Right opens a folded branch', async () => {
    const { root } = await pages({ startClosed: true })
    const li = item(root, '2')
    li.focus()
    fire(li, 'keydown', { key: 'ArrowDown', code: 'ArrowDown' })
    expect(document.activeElement).toBe(item(root, '3'))
    fire(item(root, '3'), 'keydown', { key: 'ArrowRight', code: 'ArrowRight' })
    await flushPromises()
    expect(item(root, '3').getAttribute('aria-expanded')).toBe('true')
  })

  it('a click on a tool button keeps the focus on that tool', async () => {
    const { root } = await pages()
    expect(row(root, '2').querySelector('[data-dir="down"]')).toBeNull() // tools are drawn for the row under the pointer or the focus only
    fire(row(root, '2'), 'pointerenter', { bubbles: false })
    await flushPromises()
    const down = row(root, '2').querySelector('[data-dir="down"]')
    down.focus()
    down.click()
    await flushPromises()
    expect(document.activeElement).toBe(row(root, '2').querySelector('[data-dir="down"]'))
    expect(order(root).indexOf('3')).toBeLessThan(order(root).indexOf('2'))
  })
})

describe('7. the phone: «Move» and two taps', () => {
  const menuEl = () => document.body.querySelector('[role="menu"]')
  const entry = (label) => [...document.body.querySelectorAll('[role="menuitem"]')].find((li) => li.textContent.trim() === label)

  it('no handles on a phone, one «Move» button on every row but the locked one', async () => {
    const { root } = await pages({ phone: true })
    expect(root.querySelectorAll('.pt-grip')).toHaveLength(0)
    const movers = [...root.querySelectorAll('.pt-mv')]
    expect(movers).toHaveLength(8) // 10 pages, two are locked (home, legal)
    expect(movers[0].getAttribute('aria-label')).toBe('Move About us')
    expect(movers[0].getAttribute('aria-haspopup')).toBe('menu')
    root.querySelectorAll('[data-pc-section="nodecontent"]').forEach((el) => expect(el.getAttribute('draggable')).toBe('false'))
  })

  it('tap 1 opens the four steps, tap 2 moves (2 touches); the steps that are not possible are disabled', async () => {
    const { api, root } = await pages({ phone: true })
    row(root, '2').querySelector('.pt-mv').click() // tap 1
    await flushPromises()
    expect(menuEl()).not.toBeNull()
    expect([...document.body.querySelectorAll('[role="menuitem"]')].map((li) => li.textContent.trim())).toEqual(['Up', 'Down', 'Nest', 'Out'])
    expect(entry('Out').getAttribute('data-p-disabled')).toBe('true') // a top level page cannot go out
    expect(entry('Down').getAttribute('data-p-disabled')).not.toBe('true')
    entry('Down').querySelector('.p-menu-item-content').click() // tap 2
    await flushPromises()
    expect(api.moves).toHaveLength(1)
    expect(api.moves[0].to).toEqual({ parentId: null, index: 2 })
    expect(order(root).indexOf('3')).toBeLessThan(order(root).indexOf('2'))
  })

  it('«Nest» on a phone puts the page inside the brother above', async () => {
    const { api, root } = await pages({ phone: true })
    row(root, '5').querySelector('.pt-mv').click()
    await flushPromises()
    entry('Nest').querySelector('.p-menu-item-content').click()
    await flushPromises()
    expect(api.moves[0].to.parentId).toBe(4)
  })

  it('a step that the rule forbids is disabled in the menu (like the disabled tools of SortableTree)', async () => {
    const { api, root } = await pages({ phone: true })
    row(root, '41').querySelector('.pt-mv').click()
    await flushPromises()
    expect(entry('Out').getAttribute('data-p-disabled')).toBe('true') // an article may not go to the top
    entry('Out').querySelector('.p-menu-item-content').click()
    await flushPromises()
    expect(api.moves).toHaveLength(0)
  })
})

describe('8. open and fold: startClosed, foldable=false, expandAll, collapseAll, reveal', () => {
  const expanded = (root, id) => item(root, id).getAttribute('aria-expanded')

  it('all branches start open by default; a click on the twist folds, Tree gives aria-expanded', async () => {
    const { root } = await pages()
    expect(expanded(root, '3')).toBe('true')
    expect(order(root)).toContain('31')
    item(root, '3').querySelector('[data-pc-section="nodetogglebutton"]').click()
    await flushPromises()
    expect(expanded(root, '3')).toBe('false')
    expect(order(root)).not.toContain('31')
    expect(expanded(root, '4')).toBe('true')
  })

  it('the twist has a name that follows its state', async () => {
    const { root } = await pages()
    const toggle = () => item(root, '3').querySelector('[data-pc-section="nodetogglebutton"]')
    expect(toggle().getAttribute('aria-label')).toBe('Collapse Services')
    toggle().click()
    await flushPromises()
    expect(toggle().getAttribute('aria-label')).toBe('Expand Services')
  })

  it('startClosed: everything folded; expandAll / collapseAll / reveal', async () => {
    const { api, root } = await pages({ startClosed: true })
    expect(expanded(root, '3')).toBe('false')
    expect(order(root)).toEqual(['1', '2', '3', '4', '5', '6'])
    api.tree.value.expandAll()
    await flushPromises()
    expect(order(root)).toHaveLength(10)
    api.tree.value.collapseAll()
    await flushPromises()
    expect(order(root)).toHaveLength(6)
    api.tree.value.reveal(41)
    await flushPromises()
    expect(order(root)).toEqual(['1', '2', '3', '4', '41', '42', '5', '6'])
    expect(expanded(root, '3')).toBe('false')
  })

  it('default mode: collapseAll folds everything, expandAll opens everything again, reveal opens the way to a node', async () => {
    const { api, root } = await pages()
    api.tree.value.collapseAll()
    await flushPromises()
    expect(order(root)).toHaveLength(6)
    api.tree.value.reveal(32)
    await flushPromises()
    expect(order(root)).toEqual(['1', '2', '3', '31', '32', '4', '5', '6'])
    api.tree.value.expandAll()
    await flushPromises()
    expect(order(root)).toHaveLength(10)
  })

  it('foldable=false: no twists are shown and a branch cannot be folded by a click or the keyboard', async () => {
    const { root } = await menu()
    root.querySelectorAll('[data-pc-section="nodetogglebutton"]').forEach((b) => expect(b.classList.contains('pt-nofold')).toBe(true))
    expect(expanded(root, 'm2')).toBe('true')
    item(root, 'm2').querySelector('[data-pc-section="nodetogglebutton"]').click()
    await flushPromises()
    expect(expanded(root, 'm2')).toBe('true')
    expect(order(root)).toContain('m21')
    item(root, 'm2').focus()
    fire(item(root, 'm2'), 'keydown', { key: 'ArrowLeft', code: 'ArrowLeft' })
    await flushPromises()
    expect(expanded(root, 'm2')).toBe('true')
    expect(order(root)).toContain('m21')
  })

  it('a branch folded before a move is opened by the move onto it (the moved row stays visible)', async () => {
    const { api, root } = await pages()
    item(root, '3').querySelector('[data-pc-section="nodetogglebutton"]').click()
    await flushPromises()
    expect(order(root)).not.toContain('31')
    dragRow(root, '5', '3', 'inside')
    await flushPromises()
    expect(api.moves[0].to.parentId).toBe(3)
    expect(order(root)).toContain('5')
    expect(expanded(root, '3')).toBe('true')
  })
})
