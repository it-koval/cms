import { describe, expect, it } from 'vitest'
import * as T from '@/components/ui/treeOps.js'
import { t } from '@/i18n/index.js'
import { menuItems, pageLocked, pageRule, pageTree, recordTree } from './data.js'
import { ancestorIds, branchKeys, moveFromDrop, moveFromKeys, toTreeNodes } from './treeNodes.js'

const ev = (drag, drop, pos) => ({ dragNode: { key: String(drag) }, dropNode: { key: String(drop) }, dropPosition: pos })

describe('toTreeNodes', () => {
  it('maps a nested tree to Tree nodes: string keys, original node in data, level, locked nodes are not draggable', () => {
    const nodes = toTreeNodes(pageTree(), { label: (n) => n.title, locked: pageLocked })
    expect(nodes.map((n) => n.key)).toEqual(['1', '2', '3', '4', '5', '6'])
    expect(nodes[2].children.map((n) => [n.key, n.level])).toEqual([['31', 2], ['32', 2]])
    expect(nodes[0]).toMatchObject({ label: 'Home', draggable: false, droppable: true })
    expect(nodes[0].locked).toBe('The home page stays first')
    expect(nodes[1]).toMatchObject({ draggable: true, locked: false })
    expect(nodes[2].data.title).toBe('Services')
  })

  it('works with the other id/kids keys (menu: _id)', () => {
    const nodes = toTreeNodes(menuItems(2), { id: '_id' })
    expect(nodes.map((n) => n.key)).toEqual(['m1', 'm2', 'm3', 'm4'])
    expect(nodes[1].children.map((n) => n.key)).toEqual(['m21', 'm22'])
  })

  it('records (flat list with parentId, T.nest) become a tree too', () => {
    const nodes = toTreeNodes(recordTree(), { label: (n) => n.title })
    expect(nodes[0].children.map((n) => n.label)).toEqual(['Chairs', 'Tables'])
    expect(Object.keys(branchKeys(recordTree()))).toEqual(['c1', 'c3'])
  })

  it('does not change what it is given', () => {
    const tree = pageTree()
    const copy = JSON.stringify(tree)
    toTreeNodes(tree, { locked: pageLocked })
    expect(JSON.stringify(tree)).toBe(copy)
  })

  it('ancestorIds lists the branches above a node', () => {
    expect(ancestorIds(pageTree(), 41)).toEqual(['4'])
    expect(ancestorIds(pageTree(), 2)).toEqual([])
    expect(ancestorIds(recordTree(), 'c4')).toEqual(['c3', 'c1'])
  })
})

describe('moveFromKeys: dropPosition -1 / 0 / 1 agree with treeOps.move', () => {
  const tree = pageTree()
  const cases = [
    // [drag, drop, position, expected parentId, expected final index]
    [5, 2, -1, null, 1],
    [5, 2, 1, null, 2],
    [2, 5, 1, null, 4], // the dragged node leaves first: 5 steps up to index 4
    [2, 5, -1, null, 3],
    [2, 5, 0, 5, 0], // inside a node without children
    [2, 3, 0, 3, 2], // inside = the last child
    [5, 3, 1, 3, 0], // after an OPEN branch = its first child (the line is drawn between the row and its children)
    [32, 31, -1, 3, 0],
    [32, 31, 1, 3, 1],
    [31, 32, 1, 3, 1], // after the last brother: it goes to the end (final index 1)
  ]
  it.each(cases)('drag %s onto %s at %s -> parent %s index %s', (drag, drop, pos, parentId, index) => {
    const r = moveFromKeys(tree, drag, drop, pos, {})
    expect(r.ok).toBe(true)
    expect(r.to).toEqual({ parentId, index })
    const direct = T.move(tree, drag, parentId, index, {})
    expect(r.nodes).toEqual(direct.nodes)
    expect(T.find(r.nodes, drag).index).toBe(index)
  })

  it('same place is ok:true, same:true (nothing to do)', () => {
    const r = moveFromKeys(tree, 31, 32, -1, {})
    expect(r).toMatchObject({ ok: true, same: true })
  })

  it('after a folded branch goes after it, not inside', () => {
    const r = moveFromKeys(tree, 5, 3, 1, { isOpen: () => false })
    expect(r.to).toEqual({ parentId: null, index: 3 })
  })

  it('into itself and into its own branch is refused with the treeOps words', () => {
    expect(moveFromKeys(tree, 3, 3, 0, {}).reason).toBe(t('ui.tree_into_self'))
    expect(moveFromKeys(tree, 3, 31, 0, {}).reason).toBe(t('ui.tree_into_branch'))
  })

  it('moveFromDrop reads the Tree event', () => {
    const r = moveFromDrop(tree, ev(5, 2, -1), {})
    expect(r.to).toEqual({ parentId: null, index: 1 })
  })

  it('a node that is gone is refused with the treeOps words', () => {
    expect(moveFromKeys(tree, 999, 2, 0, {}).ok).toBe(false)
    expect(moveFromKeys(tree, 5, 999, 0, {}).ok).toBe(false)
  })

  it('canDrop rule and the locked place', () => {
    expect(moveFromKeys(tree, 41, 2, 0, { canDrop: pageRule }).reason).toBe('An article can only live inside News')
    expect(moveFromKeys(tree, 41, 42, 1, { canDrop: pageRule }).ok).toBe(true)
    expect(moveFromKeys(tree, 5, 1, -1, { locked: pageLocked }).reason).toBe(t('ui.tree_home_first'))
    expect(moveFromKeys(tree, 5, 1, 1, { locked: pageLocked }).reason).toBe(t('ui.tree_home_first'))
    expect(moveFromKeys(tree, 5, 1, 0, { locked: pageLocked }).ok).toBe(true) // a locked node can still be a parent
  })

  it('maxDepth 2 (menu): a branch cannot go one level deeper, a leaf can', () => {
    const menu = menuItems(2)
    const o = { id: '_id', maxDepth: 2 }
    expect(moveFromKeys(menu, 'm3', 'm1', 0, o).ok).toBe(true)
    const deep = moveFromKeys(menu, 'm2', 'm1', 0, o)
    expect(deep.ok).toBe(false)
    expect(deep.reason).toBe(t('ui.tree_too_deep', { max: 2 }))
    expect(moveFromKeys(menu, 'm1', 'm21', 0, o).reason).toBe(t('ui.tree_too_deep', { max: 2 }))
  })

  it('does not change what it is given', () => {
    const copy = JSON.stringify(tree)
    moveFromKeys(tree, 5, 2, -1, {})
    expect(JSON.stringify(tree)).toBe(copy)
  })
})
