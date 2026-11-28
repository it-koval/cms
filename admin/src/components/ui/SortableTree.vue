<script setup>
// A tree whose nodes people move: by dragging the handle, or from the keyboard. ONE component for the page tree, the menu items, the records of a collection with tree(), the folders of the media library.
// It draws and listens; it never changes what it was given: every move is validated (treeOps.js) and handed to the parent as a `move` event, the parent saves it and gives the new tree back.
//
//   <SortableTree :nodes="tree" :max-depth="2" :can-drop="rule" :locked="(n) => n.fixed" @move="save" @invalid="toast.error">
//     <template #default="{ node, level, hasKids, open }">…the row's content…</template>
//     <template #actions="{ node }">…buttons on the right…</template>
//   </SortableTree>
//
// nodes      nested: [{ id, ...whatever, children: [...] }]  (id-key / kids-key rename the two keys); treeOps.nest(flatRows) makes one from [{ id, parentId, ... }]
// max-depth  levels allowed, counted from 1 (a menu with one nested level = 2; no limit by default); a node with children counts with all its branch
// can-drop   ({ node, parent, index, nodes }) => true | false | 'reason in plain words' — the rule «куда можно», asked after the built in rules (not into itself or its own branch, depth)
// locked     (node) => boolean | 'reason' — a node that is not moved at all (the home page): no handle, nothing can be dropped on its place, it can still be a parent
// tools      the buttons «Выше / Ниже / Вложить / Вынести» on every row (the keyboard way); off when the rows have their own (the menu editor)
// disabled   nothing moves (while a save is on its way)
// EVENTS     move({ id, node, parentId, index, from:{parentId,index}, to:{parentId,index}, nodes, groups }) — `nodes` is the new tree, `groups` the parents whose children changed
//            (treeOps.payload(nodes, groups) gives the server's list); invalid(reason) — a move that is not allowed, in plain words
// DRAG       by the handle (useSortableTree: pointer events, a mouse and a finger alike, the handle is also on a phone): the top quarter of a row = before it, the bottom quarter = after it, the middle = inside it
//            (as the last child); the bottom quarter of an open branch with children = its first child. A line or a frame shows where it lands; a place that is not allowed shows the reason under the tree and takes no drop. Escape cancels a drag.
// A PHONE: every row also gets one button «Переместить», an ActionMenu of the same four steps (Выше / Ниже / Вложить / Вынести): two touches.
// KEYBOARD   on the handle: Alt + ↑ ↓ (up, down), Alt + → (into the brother above), Alt + ← (out next to the parent). The focus stays on what was pressed, a polite live line says where the node is now.
import { computed, nextTick, ref, watch } from 'vue'
import Button from 'primevue/button'
import Message from 'primevue/message'
import Icon from './Icon.vue'
import ActionMenu from './ActionMenu.vue'
import { useSortableTree } from './useSortableTree.js'
import { tip } from '@/primevue/tip.js'
import { vp } from '@/utils/viewport.js'
import * as T from './treeOps.js'
import { t } from '@/i18n/index.js'

const props = defineProps({
  nodes: { type: Array, default: () => [] },
  idKey: { type: String, default: 'id' },
  kidsKey: { type: String, default: 'children' },
  maxDepth: { type: Number, default: Infinity },
  canDrop: { type: Function, default: null },
  locked: { type: Function, default: null },
  label: { type: Function, default: (n) => n.label || n.title || String(n.id) },
  rowClass: { type: Function, default: null },
  tools: { type: Boolean, default: true },
  disabled: { type: Boolean, default: false },
  ariaLabel: { type: String, default: () => t('ui.tree_label') },
  startClosed: { type: Boolean, default: false }, // branches start folded
  foldable: { type: Boolean, default: true }, // a twist to fold a branch (off: every branch is always open)
  bare: { type: Boolean, default: false }, // the rows draw no frame of their own (the content has its own)
})
const emit = defineEmits(['move', 'invalid'])

const opts = computed(() => ({ id: props.idKey, kids: props.kidsKey, maxDepth: props.maxDepth, canDrop: props.canDrop }))
const idOf = (n) => n[props.idKey]
const lockOf = (n) => (props.locked ? props.locked(n) : false)

/* ---------- open / folded ---------- */
const folded = ref(new Set()) // ids of folded branches (all open unless startClosed)
const opened = ref(new Set()) // with startClosed: ids of opened ones
const isOpen = (id) => (!props.foldable ? true : props.startClosed ? opened.value.has(id) : !folded.value.has(id))
function toggle(id) {
  const set = new Set(props.startClosed ? opened.value : folded.value)
  if (set.has(id)) set.delete(id)
  else set.add(id)
  if (props.startClosed) opened.value = set
  else folded.value = set
}
const list = computed(() => T.rows(props.nodes, isOpen, opts.value))
const branchIds = computed(() => {
  const out = []
  const walk = (nodes) => nodes.forEach((n) => { const k = n[props.kidsKey] || []; if (k.length) { out.push(idOf(n)); walk(k) } })
  walk(props.nodes)
  return out
})
function expandAll() { if (props.startClosed) opened.value = new Set(branchIds.value); else folded.value = new Set() }
function collapseAll() { if (props.startClosed) opened.value = new Set(); else folded.value = new Set(branchIds.value) }
function reveal(id) { // open every branch above a node (after it was moved inside a folded one)
  const set = new Set(props.startClosed ? opened.value : folded.value)
  let at = T.find(props.nodes, id, opts.value)
  while (at && at.parent) {
    if (props.startClosed) set.add(idOf(at.parent))
    else set.delete(idOf(at.parent))
    at = T.find(props.nodes, idOf(at.parent), opts.value)
  }
  if (props.startClosed) opened.value = set
  else folded.value = set
}

/* ---------- what each row's buttons may do ---------- */
const DIRS = ['up', 'down', 'in', 'out']
const stepOk = computed(() => {
  if (!props.tools || props.disabled) return {}
  const out = {}
  list.value.forEach((r) => {
    const id = idOf(r.node)
    out[id] = lockOf(r.node) ? {} : Object.fromEntries(DIRS.map((d) => [d, T.canStep(props.nodes, id, d, opts.value).ok]))
  })
  return out
})
const TOOLS = [
  { dir: 'up', icon: 'up', text: t('ui.tree_up'), title: t('ui.tree_up_title') },
  { dir: 'down', icon: 'down', text: t('ui.tree_down'), title: t('ui.tree_down_title') },
  { dir: 'in', icon: 'chevR', text: t('ui.tree_in'), title: t('ui.tree_in_title') },
  { dir: 'out', icon: 'chevL', text: t('ui.tree_out'), title: t('ui.tree_out_title') },
]

/* ---------- the row menu of a phone: ActionMenu (a sheet from the bottom) ---------- */
const menu = ref(null)
const mn = ref({ open: false, row: null })
const menuOk = (dir) => !!(mn.value.row && (stepOk.value[idOf(mn.value.row.node)] || {})[dir])
const menuModel = computed(() => TOOLS.map((tool) => ({ label: tool.text, icon: tool.icon, disabled: !menuOk(tool.dir), command: () => { if (mn.value.row) doStep(mn.value.row, tool.dir) } })))
function openMenu(row, e) {
  mn.value = { ...mn.value, row }
  menu.value?.toggle(e)
}

/* ---------- announcing and focus ---------- */
const live = ref('')
const root = ref(null)
let focusAfter = null // { id, dir, at, ready } — after the parent gives the new tree back (and is enabled again), the focus returns to what was pressed (a save that failed leaves it; it expires)
// A parent that saves the move disables the tree while it waits (`disabled`): a disabled button cannot take the focus, and the browser drops the focus of a button that becomes disabled.
// So the new tree only marks the focus as ready, and it goes back when the tree is enabled (D6 of the browser acceptance: after Alt + arrow the focus was lost on the page tree).
async function restoreFocus() {
  const f = focusAfter
  if (!f || !f.ready || props.disabled) return
  focusAfter = null
  if (Date.now() - f.at > 8000) return
  reveal(f.id)
  await nextTick()
  const row = root.value && root.value.querySelector(`[data-id="${CSS.escape(String(f.id))}"]`)
  if (!row) return
  const pressed = f.dir && row.querySelector(`[data-dir="${f.dir}"]:not([disabled])`)
  const target = pressed || row.querySelector('[data-sort-handle]:not([disabled])')
  if (target) target.focus({ preventScroll: false })
}
watch(() => props.nodes, () => { if (focusAfter) focusAfter.ready = true; restoreFocus() })
watch(() => props.disabled, restoreFocus)
function describe(result) {
  const at = T.find(result.nodes, result.id, opts.value)
  if (!at) return ''
  const place = { name: props.label(at.node), place: at.index + 1, total: at.siblings.length }
  return at.parent ? t('ui.tree_at_parent', { ...place, parent: props.label(at.parent) }) : t('ui.tree_at_top', place)
}

/* ---------- moving ---------- */
function commit(id, r, dir = '') {
  if (!r.ok) {
    live.value = r.reason
    emit('invalid', r.reason)
    return false
  }
  if (r.same) return false
  const at = T.find(r.nodes, id, opts.value)
  live.value = describe({ nodes: r.nodes, id })
  focusAfter = { id, dir, at: Date.now(), ready: false }
  emit('move', { id, node: at ? at.node : null, parentId: r.to.parentId, index: r.to.index, from: r.from, to: r.to, nodes: r.nodes, groups: T.groupsOf(r) })
  return true
}
function doStep(row, dir) {
  if (props.disabled || lockOf(row.node)) return
  commit(idOf(row.node), T.step(props.nodes, idOf(row.node), dir, opts.value), dir)
}
const KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowRight: 'in', ArrowLeft: 'out' }
function onGripKey(e, row) {
  const dir = KEYS[e.key]
  if (!dir || !e.altKey) return
  e.preventDefault()
  doStep(row, dir)
}

/* ---------- dragging: the handle (pointer events, useSortableTree) is the only thing that drags: the rows may hold inputs ---------- */
// the composable works on { id, name, children } copies; the rules (depth, canDrop, locked, the home page first) are ours and are asked here
const shape = computed(() => {
  const walk = (nodes) => nodes.map((n) => ({ id: idOf(n), name: props.label(n), children: walk(n[props.kidsKey] || []) }))
  return walk(props.nodes)
})
/** The bottom quarter of an OPEN branch with children: «after» means its first child (the node is drawn right under the row), as before the move to PrimeVue. */
function resolveDrop(drop) {
  if (drop.zone !== 'after') return null
  const row = list.value.find((r) => String(idOf(r.node)) === String(drop.id))
  return row && row.hasKids && row.open ? { parentId: idOf(row.node), position: 0 } : null
}
/** What a drop on this row in this zone would do: the result of T.move, or the reason for a place that is not for anyone. */
function judge(dragId, drop) {
  if (dragId == null || !drop) return null
  const res = sort.landing(dragId, drop) // the same place the release sends (resolveDrop included)
  if (!res) return null
  const target = T.find(props.nodes, drop.id, opts.value)
  if (target && lockOf(target.node) && drop.zone !== 'inside') return { ok: false, home: true, reason: t('ui.tree_home_first'), res }
  const r = T.move(props.nodes, dragId, res.parentId, res.position, opts.value)
  return { ok: r.ok && !r.same, reason: r.same ? '' : r.reason, res, r }
}
let lastJudge = null // what the place under the pointer said at the last move: the release comes after drop was cleared
function onSortChange(_tree, move) {
  if (!move || props.disabled) return
  const target = T.find(props.nodes, move.id, opts.value)
  if (!target || lockOf(target.node)) return
  if (lastJudge && lastJudge.home) { live.value = lastJudge.reason; emit('invalid', lastJudge.reason); return }
  // `move` is the landing place (resolveDrop included); the tree may have changed since the pointer was over it: ask the rules again
  commit(move.id, T.move(props.nodes, move.id, move.parentId, move.position, opts.value))
}
// autoscroll near the edge of a drag: the nearest scrolling ancestor, else the window (as a box of the visible part: the rect of <html> is the whole document)
function scroller() {
  for (let el = root.value && root.value.parentElement; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
    const oy = getComputedStyle(el).overflowY
    if ((oy === 'auto' || oy === 'scroll' || oy === 'overlay') && el.scrollHeight > el.clientHeight) return el
  }
  const doc = document.scrollingElement || document.documentElement
  return {
    getBoundingClientRect: () => ({ top: 0, bottom: window.innerHeight, left: 0, right: window.innerWidth }),
    get scrollTop() { return doc.scrollTop },
    set scrollTop(v) { doc.scrollTop = v },
  }
}
const sort = useSortableTree({ tree: () => shape.value, onChange: onSortChange, labelOf: (n) => n.name, scrollEl: scroller, resolveDrop })
watch(() => sort.liveMessage.value, (m) => { if (m) live.value = m })
const dropOn = (row) => (sort.drop.value && String(sort.drop.value.id) === String(idOf(row.node)) ? sort.drop.value : null)
const verdict = computed(() => judge(sort.dragId.value, sort.drop.value))
watch(verdict, (v) => { if (v) lastJudge = v }, { flush: 'sync' })
watch(() => sort.dragId.value, (id) => { if (id != null) lastJudge = null }, { flush: 'sync' })
const why = computed(() => (sort.dragId.value != null && verdict.value && !verdict.value.ok ? verdict.value.reason : ''))
const handleProps = (row) => ({ ...sort.handleProps({ id: idOf(row.node), name: props.label(row.node) }), onKeydown: (e) => onGripKey(e, row) })

defineExpose({ expandAll, collapseAll, reveal, folded, isOpen })
</script>

<template>
  <div ref="root" :class="['st-wrap', { bare }]">
    <ul class="st" role="tree" :aria-label="ariaLabel">
      <li
        v-for="row in list" :key="idOf(row.node)" role="treeitem" :aria-level="row.level" :aria-posinset="row.index + 1" :aria-setsize="row.count"
        :aria-expanded="row.hasKids ? row.open : undefined" :data-id="idOf(row.node)" class="st-item" :style="{ '--lv': row.level - 1 }"
      >
        <div
          :ref="sort.setItemRef(idOf(row.node))"
          :class="['st-row', rowClass && rowClass(row.node), {
            dragging: sort.dragId.value != null && String(sort.dragId.value) === String(idOf(row.node)),
            over: !!dropOn(row),
            'd-before': !!dropOn(row) && dropOn(row).zone === 'before', 'd-after': !!dropOn(row) && dropOn(row).zone === 'after',
            'd-inside': !!dropOn(row) && dropOn(row).zone === 'inside', 'd-bad': !!dropOn(row) && !(verdict && verdict.ok),
          }]"
        >
          <Button
            v-if="!lockOf(row.node)" v-tooltip.bottom="tip(t('ui.tree_grip_title'))" type="button" variant="text" severity="secondary" size="small" class="st-grip" :disabled="disabled" v-bind="handleProps(row)"
          ><template #icon><Icon name="grip" size="s16" /></template></Button>
          <span v-else v-tooltip.bottom="tip(typeof lockOf(row.node) === 'string' ? lockOf(row.node) : t('ui.tree_fixed'))" class="st-grip st-fixed" role="img" :aria-label="typeof lockOf(row.node) === 'string' ? lockOf(row.node) : t('ui.tree_fixed')"><Icon name="lock" size="s14" /></span>
          <Button
            v-if="foldable && row.hasKids" type="button" variant="text" severity="secondary" size="small" rounded :class="['st-twist', { open: row.open }]"
            :aria-label="t(row.open ? 'ui.tree_fold' : 'ui.tree_unfold', { name: label(row.node) })" @click="toggle(idOf(row.node))"
          ><template #icon><Icon name="chevR" size="s14" /></template></Button>
          <span v-else-if="foldable" class="st-sp" />
          <div class="st-body">
            <slot :node="row.node" :level="row.level" :has-kids="row.hasKids" :open="row.open">{{ label(row.node) }}</slot>
          </div>
          <Button
            v-if="tools && !lockOf(row.node) && vp.phone" type="button" variant="text" severity="secondary" size="small" class="st-mv" aria-haspopup="menu" :disabled="disabled"
            :aria-expanded="mn.open && mn.row === row" :aria-label="t('ui.move_label', { name: label(row.node) })" @click="openMenu(row, $event)"
          ><template #icon><Icon name="swap" size="s16" /></template></Button>
          <span v-else-if="tools && !lockOf(row.node)" class="st-tools">
            <Button
              v-for="tool in TOOLS" :key="tool.dir" v-tooltip.bottom="tip(tool.title)" type="button" variant="text" severity="secondary" size="small" :data-dir="tool.dir"
              :aria-label="`${tool.text}: ${label(row.node)}`" :disabled="disabled || !(stepOk[idOf(row.node)] || {})[tool.dir]" @click="doStep(row, tool.dir)"
            ><template #icon><Icon :name="tool.icon" size="s14" /></template></Button>
          </span>
          <span class="st-acts"><slot name="actions" :node="row.node" :level="row.level" /></span>
        </div>
      </li>
    </ul>
    <ActionMenu ref="menu" :model="menuModel" :label="t('ui.tree_move')" @show="mn.open = true" @hide="mn.open = false" />
    <Message v-if="why" class="st-why" severity="error" size="small" variant="simple" role="status"><template #icon><Icon name="info" size="s14" /></template>{{ why }}</Message>
    <div class="sr" role="status" aria-live="polite" aria-atomic="true">{{ live }}</div>
  </div>
</template>

<style scoped>
.st-wrap { position: relative; }
.st { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
.st-item { padding-left: calc(var(--lv) * 30px); }
.st-row { position: relative; display: flex; align-items: center; gap: 4px; min-height: 42px; padding: 3px 8px 3px 2px; border: 1px solid var(--hair); border-radius: var(--r); background: #fff; }
.st-row:hover, .st-row:focus-within { border-color: var(--ctl); }
.st-body { flex: 1; min-width: 0; }
.st-grip { flex: none; color: var(--ink-3); cursor: grab; }
.st-grip:active { cursor: grabbing; }
.st-grip:disabled { cursor: default; }
.st-fixed { cursor: default; display: grid; place-items: center; width: 28px; height: 32px; }
.st-twist { flex: none; color: var(--ink-2); }
.st-twist :deep(.ic) { transition: transform var(--dur); }
.st-twist.open :deep(.ic) { transform: rotate(90deg); }
.st-sp { flex: none; width: 28px; }
.st-tools { flex: none; display: inline-flex; opacity: 0; transition: opacity var(--dur); }
.st-row:hover .st-tools, .st-row:focus-within .st-tools { opacity: 1; }
.st-acts { flex: none; display: inline-flex; align-items: center; gap: 2px; }
.st-row.dragging { opacity: .45; }
.bare .st-row { min-height: 0; padding: 0; border: 0; background: none; border-radius: 0; }
.bare .st-row:hover, .bare .st-row:focus-within { border: 0; }
.bare .st-body { padding: 0; }
.bare .st-row.d-inside { border: 0; background: none; box-shadow: none; outline: 2px solid var(--cy); outline-offset: 0; border-radius: var(--r); }
/* the drop mark: a line above or below the row, a frame when the node goes inside */
.st-row.d-before::before, .st-row.d-after::after { content: ""; position: absolute; left: -2px; right: -2px; height: 3px; border-radius: 2px; background: var(--cy); pointer-events: none; z-index: 2; }
.st-row.d-before::before { top: -5px; }
.st-row.d-after::after { bottom: -5px; }
.st-row.d-inside { border-color: var(--cy); background: var(--cy-50); box-shadow: 0 0 0 2px var(--cy-100); }
.st-row.d-bad { border-color: var(--red); background: var(--red-50); box-shadow: none; }
.st-row.d-bad::before, .st-row.d-bad::after { background: var(--red); }
.st-why { margin: 8px 2px 0; }
@media (hover: none) { .st-tools { opacity: 1; } }
@media (max-width: 767px) { .st-item { padding-left: calc(var(--lv) * 18px); } .st-row { padding-left: 2px; } }
</style>
