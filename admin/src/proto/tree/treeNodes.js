// Prototype P3: the pure data layer between our nested trees (treeOps.js) and PrimeVue Tree. Candidate for src/components/ui/treeNodes.js (SPEC 1.4.2 U1).
//   toTreeNodes(nodes, opts)                       our nested tree -> Tree nodes { key, label, data, locked, level, draggable, droppable, children }
//   moveFromKeys(nodes, dragKey, dropKey, pos, o)   what a drop at dropPosition -1 | 0 | 1 does: the treeOps.move result (+ the locked-place rule)
//   moveFromDrop(nodes, e, o)                       the same from the first `node-drop` event of Tree (`e.dragNode.key`, `e.dropNode.key`, `e.dropPosition`)
//   branchKeys / revealKeys                          helpers for expanded-keys
// Nothing here changes its input. Tree keys are STRINGS (Tree's expandedKeys is an object); treeOps compares ids as strings too.
import { markRaw } from 'vue'
import * as T from '@/components/ui/treeOps.js'
import { t } from '@/i18n/index.js'

const O = (o = {}) => ({ id: 'id', kids: 'children', maxDepth: Infinity, canDrop: null, ...o })
const kidsOf = (n, o) => (Array.isArray(n[o.kids]) ? n[o.kids] : [])

/** Our nested tree -> Tree nodes. `locked(node)` -> false | true | 'reason': a locked node is not draggable (it can still take a drop inside). */
export function toTreeNodes(nodes, { id = 'id', kids = 'children', label = (n) => n.label || n.title || String(n[id]), locked = null } = {}) {
  const walk = (list, level) => (list || []).map((n) => {
    const lock = locked ? locked(n) : false
    // markRaw: Tree keeps the dragged node in its reactive data(); a reactive proxy is never === the plain node, and then Tree's own guards
    // «not onto itself, not into its own branch» (allowDrop) never match. Raw nodes keep them working.
    return markRaw({
      key: String(n[id]),
      label: label(n),
      data: n,
      locked: lock || false,
      level,
      draggable: !lock,
      droppable: true,
      children: walk(Array.isArray(n[kids]) ? n[kids] : [], level + 1),
    })
  })
  return walk(nodes, 1)
}

/** { key: true } for every node that has children. */
export function branchKeys(nodes, opts) {
  const o = O(opts)
  const out = {}
  const walk = (list) => (list || []).forEach((n) => { const k = kidsOf(n, o); if (k.length) { out[String(n[o.id])] = true; walk(k) } })
  walk(nodes)
  return out
}

/** The ids of every branch above a node. */
export function ancestorIds(nodes, id, opts) {
  const o = O(opts)
  const out = []
  let at = T.find(nodes, id, o)
  while (at && at.parent) { out.push(String(at.parent[o.id])); at = T.find(nodes, at.parent[o.id], o) }
  return out
}

/**
 * A drop on a row. dropPosition -1 = before the row, 1 = after it (an OPEN branch: the first child, the line is drawn between the row and its children), 0 = inside it (last child).
 * `isOpen(id)` says whether a branch is open; `locked(node)` is the rule of the home page: the place before/after a locked node is nobody's.
 * Answers the treeOps.move result ({ ok, same, reason, nodes, from, to }).
 */
export function moveFromKeys(nodes, dragKey, dropKey, position, { isOpen = () => true, locked = null, ...opts } = {}) {
  const o = O(opts)
  const mine = T.find(nodes, dragKey, o)
  const drop = T.find(nodes, dropKey, o)
  if (!mine || !drop) return T.move(nodes, dragKey, dropKey, null, o) // the same words treeOps uses for a node that is gone
  if (locked && position !== 0 && locked(drop.node)) return { ok: false, reason: t('ui.tree_home_first'), nodes, from: null, to: null }
  const fix = (parentId, raw) => (String(mine.parentId ?? '') === String(parentId ?? '') && mine.index < raw ? raw - 1 : raw) // the dragged node leaves its place first
  let to
  const dropId = drop.node[o.id] // the original id (a number stays a number): events compare parent ids with ===
  if (position === 0) to = { parentId: dropId, index: null }
  else if (position > 0) {
    const open = kidsOf(drop.node, o).length > 0 && !!isOpen(String(dropKey))
    to = open ? { parentId: dropId, index: 0 } : { parentId: drop.parentId, index: fix(drop.parentId, drop.index + 1) }
  } else to = { parentId: drop.parentId, index: fix(drop.parentId, drop.index) }
  return T.move(nodes, dragKey, to.parentId, to.index, o)
}

/** The same from a Tree `node-drop` event. */
export function moveFromDrop(nodes, e, opts) {
  return moveFromKeys(nodes, e.dragNode.key, e.dropNode.key, e.dropPosition, opts)
}
