<script setup>
// Prototype P3: the SortableTree contract (src/components/ui/SortableTree.vue) rebuilt on PrimeVue Tree. Props, events and exposed methods are the same on purpose:
//   <ProtoTree :nodes :id-key :max-depth :can-drop :locked :tools :disabled :start-closed :foldable @move @invalid> #default="{ node, level, hasKids, open }", #actions="{ node }"
// It draws and listens; it never changes what it was given: every drop is checked by treeOps.move (through moveFromDrop) and handed to the parent as `move`; the parent gives the new tree back.
// How Tree is used (all checked by ProtoTree.test.js):
//   :validate-drop="true" and ONLY the first `node-drop` (the one that has `accept`) is handled; accept() is never called, so Tree never changes data and never emits the second event.
//   pt.nodeContent: draggable=false on the whole row (inputs in a row keep text selection), the handle in the slot is the only draggable thing (its dragstart bubbles to Tree's handler);
//                   an extra dragover handler shows the verdict BEFORE the drop (class + dropEffect + the reason under the tree).
//   Alt + arrows on the handle, focus back on the handle after the new tree arrives; a phone: no handle, one button «Move» with a menu of four steps.
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import Tree from 'primevue/tree'
import Button from 'primevue/button'
import Menu from 'primevue/menu'
import Message from 'primevue/message'
import * as T from '@/components/ui/treeOps.js'
import { branchKeys, moveFromDrop, moveFromKeys, toTreeNodes } from './treeNodes.js'

// Why not <slot> inside Tree's slot: a <slot> outlet there makes the compiler mark Tree's slots FORWARDED, Tree then takes NEW slot functions on every update and
// remounts the content of ALL rows (500 rows redrawn, the focus lost) on every move, fold or reveal. A functional component of a fixed type calls the consumer's slot instead.
const Out = (p) => p.fn(p.args)

const props = defineProps({
  nodes: { type: Array, default: () => [] },
  idKey: { type: String, default: 'id' },
  kidsKey: { type: String, default: 'children' },
  maxDepth: { type: Number, default: Infinity },
  canDrop: { type: Function, default: null },
  locked: { type: Function, default: null },
  label: { type: Function, default: (n) => n.label || n.title || String(n.id) },
  tools: { type: Boolean, default: true },
  disabled: { type: Boolean, default: false },
  ariaLabel: { type: String, default: 'Tree' },
  startClosed: { type: Boolean, default: false },
  foldable: { type: Boolean, default: true },
  phone: { type: Boolean, default: null }, // null: follow (max-width: 767px)
})
const emit = defineEmits(['move', 'invalid'])

const opts = computed(() => ({ id: props.idKey, kids: props.kidsKey, maxDepth: props.maxDepth, canDrop: props.canDrop }))
const idOf = (n) => n[props.idKey]
const lockOf = (n) => (props.locked ? props.locked(n) : false)
const treeNodes = computed(() => toTreeNodes(props.nodes, { id: props.idKey, kids: props.kidsKey, label: props.label, locked: props.locked }))

/* ---------- phone ---------- */
const mq = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(max-width: 767px)') : null
const mqPhone = ref(!!(mq && mq.matches))
const onMq = () => { mqPhone.value = mq.matches }
if (mq && mq.addEventListener) mq.addEventListener('change', onMq)
onBeforeUnmount(() => { if (mq && mq.removeEventListener) mq.removeEventListener('change', onMq) })
const isPhone = computed(() => (props.phone === null ? mqPhone.value : props.phone))

/* ---------- open / folded (same model as SortableTree: all open unless startClosed) ---------- */
const folded = ref(new Set())
const opened = ref(new Set())
const version = ref(0)
const isOpen = (id) => (!props.foldable ? true : props.startClosed ? opened.value.has(String(id)) : !folded.value.has(String(id)))
const allBranches = () => Object.keys(branchKeys(props.nodes, opts.value))
// Tree wants an object {key: true}; a NEW object on every change, so that its own copy is replaced even when we refuse a toggle (foldable=false)
const expandedKeys = computed(() => { version.value; return Object.fromEntries(allBranches().filter(isOpen).map((k) => [k, true])) })
function onExpanded(keys) {
  if (props.foldable) {
    const open = new Set(allBranches().filter((k) => keys[k] === true))
    if (props.startClosed) opened.value = open
    else folded.value = new Set(allBranches().filter((k) => !open.has(k)))
  }
  version.value++
}
function expandAll() { if (props.startClosed) opened.value = new Set(allBranches()); else folded.value = new Set(); version.value++ }
function collapseAll() { if (props.startClosed) opened.value = new Set(); else folded.value = new Set(allBranches()); version.value++ }
function reveal(id) {
  const set = new Set(props.startClosed ? opened.value : folded.value)
  let at = T.find(props.nodes, id, opts.value)
  while (at && at.parent) {
    if (props.startClosed) set.add(String(idOf(at.parent)))
    else set.delete(String(idOf(at.parent)))
    at = T.find(props.nodes, idOf(at.parent), opts.value)
  }
  if (props.startClosed) opened.value = set
  else folded.value = set
  version.value++
}

/* ---------- what each row's buttons may do ---------- */
const TOOLS = [
  { dir: 'up', icon: 'pi pi-arrow-up', text: 'Up' },
  { dir: 'down', icon: 'pi pi-arrow-down', text: 'Down' },
  { dir: 'in', icon: 'pi pi-arrow-right', text: 'Nest' },
  { dir: 'out', icon: 'pi pi-arrow-left', text: 'Out' },
]
// asked per row and only for the row that shows its tools (500 rows x 4 steps at once cost seconds)
function okOf(key, dir) {
  if (!props.tools || props.disabled) return false
  const at = T.find(props.nodes, key, opts.value)
  return !!at && !lockOf(at.node) && T.canStep(props.nodes, key, dir, opts.value).ok
}
const active = ref('') // the row that shows its tools: the pointer is on it, or the focus is in it (a row of PrimeVue Buttons x 500 rows is too heavy to draw all at once)

/* ---------- announcing, invalid, focus ---------- */
const root = ref(null)
const live = ref('')
const lastInvalid = ref('')
let focusAfter = null // { id, dir, at }
const rowOf = (id) => root.value && [...root.value.querySelectorAll('.pt-row')].find((el) => el.dataset.id === String(id))
watch(() => props.nodes, async () => {
  if (!focusAfter) return
  const f = focusAfter
  focusAfter = null
  if (Date.now() - f.at > 8000) return
  reveal(f.id)
  await nextTick()
  const row = rowOf(f.id)
  if (!row) return
  const target = (f.dir && row.querySelector(`[data-dir="${f.dir}"]:not([disabled])`)) || row.querySelector('.pt-grip, .pt-mv')
  if (target) target.focus()
})
function describe(nodes, id) {
  const at = T.find(nodes, id, opts.value)
  if (!at) return ''
  const name = props.label(at.node)
  return at.parent ? `${name}: ${at.index + 1} of ${at.siblings.length} inside ${props.label(at.parent)}` : `${name}: ${at.index + 1} of ${at.siblings.length} at the top`
}
function commit(id, r, dir = '') {
  if (!r.ok) { live.value = r.reason; lastInvalid.value = r.reason; emit('invalid', r.reason); return false }
  if (r.same) return false
  lastInvalid.value = ''
  const at = T.find(r.nodes, id, opts.value)
  live.value = describe(r.nodes, id)
  focusAfter = { id, dir, at: Date.now() }
  emit('move', { id, node: at ? at.node : null, parentId: r.to.parentId, index: r.to.index, from: r.from, to: r.to, nodes: r.nodes, groups: T.groupsOf(r) })
  return true
}
function doStep(id, dir, fromKey = false) {
  const at = T.find(props.nodes, id, opts.value)
  if (props.disabled || !at || lockOf(at.node)) return
  commit(id, T.step(props.nodes, id, dir, opts.value), fromKey ? '' : dir) // a key on the handle keeps the focus on the handle; a click on a tool keeps it on that tool
}
const KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowRight: 'in', ArrowLeft: 'out' }
function onGripKey(e, node) {
  const dir = KEYS[e.key]
  if (!dir || !e.altKey) return
  e.preventDefault()
  doStep(idOf(node.data), dir, true)
}

/* ---------- phone menu ---------- */
const menu = ref(null)
const mnId = ref(null)
const menuItems = computed(() => TOOLS.map((x) => ({ label: x.text, icon: x.icon, disabled: mnId.value === null || !okOf(mnId.value, x.dir), command: () => { if (mnId.value !== null) doStep(mnId.value, x.dir) } })))
function openMenu(e, node) { mnId.value = idOf(node.data); menu.value.toggle(e) }

/* ---------- dragging: the handle drags, the row only listens ---------- */
// The marks of the drop are written straight to the DOM (data-pt-drop on the row, data-pt-bad on its li): the verdict changes on every dragover and must not redraw 500 TreeNodes.
// Vue never removes an attribute it did not put there, so a redraw of Tree during the drag does not wipe them.
const hoverReason = ref('')
let dragKey = ''
let mark = { key: '', pos: 99, ok: true, reason: '', el: null }
function clearMark() {
  if (mark.el) { mark.el.removeAttribute('data-pt-drop'); const li = mark.el.closest('[role="treeitem"]'); if (li) li.removeAttribute('data-pt-bad') }
  mark = { key: '', pos: 99, ok: true, reason: '', el: null }
  hoverReason.value = ''
}
function onGripStart(e, node) {
  if (props.disabled || node.locked) { e.preventDefault(); return }
  dragKey = node.key
  lastInvalid.value = ''
  e.dataTransfer.effectAllowed = 'move'
}
function endDrag() { dragKey = ''; clearMark() }
const verdictOpts = () => ({ ...opts.value, isOpen, locked: props.locked })
/** The row asks «may it land here?» on every dragover, with the same thresholds Tree uses for dropPosition (a quarter above, a quarter below). */
function onOver(e, key) {
  if (!dragKey) return
  if (key === dragKey) { if (mark.key) clearMark(); if (e.dataTransfer) e.dataTransfer.dropEffect = 'none'; return } // a node over itself: nothing to land on
  const el = e.currentTarget
  const rect = el.getBoundingClientRect()
  const y = e.clientY - rect.top
  const pos = y < rect.height * 0.25 ? -1 : y > rect.height * 0.75 ? 1 : 0
  if (mark.key !== key || mark.pos !== pos) {
    const r = moveFromKeys(props.nodes, dragKey, key, pos, verdictOpts())
    const ok = r.ok && !r.same
    const reason = r.same ? '' : r.reason
    clearMark()
    mark = { key, pos, ok, reason, el }
    el.setAttribute('data-pt-drop', ok ? (pos < 0 ? 'before' : pos > 0 ? 'after' : 'inside') : 'bad')
    const li = el.closest('[role="treeitem"]')
    if (li && !ok) li.setAttribute('data-pt-bad', '')
    hoverReason.value = ok ? '' : reason
  }
  if (e.dataTransfer) e.dataTransfer.dropEffect = mark.ok ? 'move' : 'none'
}
function onLeave(e) { if (!e.currentTarget.contains(e.relatedTarget)) clearMark() }
function onNodeDrop(e) {
  if (typeof e.accept !== 'function' || !e.dragNode || !e.dropNode) return // only the FIRST event (it has `accept`); accept() is never called, so there is no second one
  // Review (U1 item 1): Tree takes ANY dragstart that bubbles to a node (a link, selected text). Only the handle sets dragKey (onGripStart), so a drag begun anywhere else is not ours.
  // Without Tree this guard would not exist: it is logic of the wrapper (see REPORT, P3 / U1).
  if (!dragKey) return
  const dragNode = e.dragNode
  const same = e.dropNode.key === dragNode.key
  clearMark()
  dragKey = ''
  if (props.disabled || same) return
  const r = moveFromDrop(props.nodes, e, verdictOpts())
  commit(idOf(dragNode.data), r)
}

/* ---------- Tree wiring ---------- */
const whyText = computed(() => hoverReason.value || lastInvalid.value)
// static: nothing here reads reactive state, so a change of the drop mark or of the active row does not redraw the nodes
const pt = {
  nodeContent: { draggable: false, class: 'pt-content', onDragover: (e) => onOver(e, e.currentTarget.closest('[role="treeitem"]').dataset.key) },
  node: ({ context }) => ({ 'data-key': String(context.node.key) }),
  nodeLabel: { class: 'pt-label' },
  nodeToggleButton: ({ context }) => ({ class: props.foldable ? '' : 'pt-nofold', 'aria-label': `${context.expanded ? 'Collapse' : 'Expand'} ${context.node.label}` }),
}

defineExpose({ expandAll, collapseAll, reveal, isOpen })
</script>

<template>
  <div ref="root" class="pt-wrap" @dragend="endDrag" @dragleave="onLeave">
    <Tree
      :value="treeNodes" :expanded-keys="expandedKeys" :draggable-nodes="!disabled && !isPhone" :droppable-nodes="!disabled" :validate-drop="true"
      :aria-label="ariaLabel" :pt="pt" @update:expanded-keys="onExpanded" @node-drop="onNodeDrop"
    >
      <template #nodeicon />
      <template #default="{ node }">
        <div class="pt-row" :data-id="idOf(node.data)" @pointerenter="active = node.key" @focusin="active = node.key" @pointerdown="active = node.key">
          <button
            v-if="!node.locked && !isPhone" type="button" class="pt-grip" draggable="true" :disabled="disabled" :aria-label="`Drag ${label(node.data)}`" title="Drag"
            @dragstart="onGripStart($event, node)" @keydown="onGripKey($event, node)" @click.stop
          ><i class="pi pi-bars" aria-hidden="true" /></button>
          <span v-else-if="node.locked" class="pt-lock" :title="typeof node.locked === 'string' ? node.locked : 'Fixed'"><i class="pi pi-lock" aria-hidden="true" /></span>
          <div class="pt-body">
            <Out v-if="$slots.default" :fn="$slots.default" :args="{ node: node.data, level: node.level, hasKids: !!node.children.length, open: isOpen(node.key) }" />
            <template v-else>{{ node.label }}</template>
          </div>
          <Button
            v-if="tools && !node.locked && isPhone" class="pt-mv" icon="pi pi-arrows-v" severity="secondary" variant="text" aria-haspopup="menu" :disabled="disabled"
            :aria-label="`Move ${label(node.data)}`" @click.stop="openMenu($event, node)"
          />
          <span v-else-if="tools && !node.locked" class="pt-tools">
            <Button
              v-for="x in (active === node.key ? TOOLS : [])" :key="x.dir" :data-dir="x.dir" :icon="x.icon" severity="secondary" variant="text" size="small" :disabled="disabled || !okOf(node.key, x.dir)"
              :aria-label="`${x.text}: ${label(node.data)}`" @click.stop="doStep(idOf(node.data), x.dir)"
            />
          </span>
          <span class="pt-acts" @click.stop><Out v-if="$slots.actions" :fn="$slots.actions" :args="{ node: node.data, level: node.level }" /></span>
        </div>
      </template>
    </Tree>
    <Menu ref="menu" :model="menuItems" popup />
    <Message v-if="whyText" class="pt-why" severity="error" size="small" role="status">{{ whyText }}</Message>
    <div class="pt-sr" role="status" aria-live="polite" aria-atomic="true">{{ live }}</div>
  </div>
</template>

<style scoped>
.pt-wrap { position: relative; }
.pt-row { display: flex; align-items: center; gap: 4px; width: 100%; min-height: 44px; }
.pt-body { flex: 1; min-width: 0; }
.pt-grip, .pt-lock { flex: none; width: 32px; height: 36px; display: grid; place-items: center; border: 0; background: none; color: var(--p-text-muted-color); border-radius: 4px; cursor: grab; padding: 0; }
.pt-grip:hover:not(:disabled), .pt-grip:focus-visible { color: var(--p-primary-color); background: var(--p-highlight-background); }
.pt-grip:active { cursor: grabbing; }
.pt-grip:disabled { cursor: default; opacity: .5; }
.pt-lock { cursor: default; color: var(--p-text-muted-color); }
.pt-tools { flex: none; display: inline-flex; min-width: 132px; justify-content: flex-end; }
.pt-acts { flex: none; display: inline-flex; align-items: center; gap: 2px; }
.pt-mv { flex: none; width: 44px; height: 44px; }
.pt-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.pt-why { margin-top: 8px; }
/* the drop marks: Tree's own line is the «before / after» mark, a frame is «inside»; a refusal paints both red */
:deep(.p-tree-node-label.pt-label) { flex: 1; min-width: 0; padding: 0; }
:deep([data-pt-drop="inside"]) { outline: 2px solid var(--p-primary-color); outline-offset: -2px; background: var(--p-highlight-background); }
:deep([data-pt-drop="bad"]) { outline: 2px solid var(--p-red-500, #d32f2f); outline-offset: -2px; background: color-mix(in srgb, var(--p-red-500, #d32f2f) 12%, transparent); }
:deep([data-pt-bad] > .p-tree-node-drop-point) { background: var(--p-red-500, #d32f2f); }
:deep(.pt-nofold) { display: none; }
:deep(.p-tree-node-toggle-button) { width: 36px; height: 44px; margin-right: 0; }
/* a phone: no padding around the tree, 8px per nesting level (the theme's defaults are for a desktop) */
:deep(.p-tree) { padding: 0; }
:deep(.p-tree-node-content) { padding: 0 4px 0 0; }
:deep(.p-tree-node-children) { padding: 0 0 0 8px; }
@media (min-width: 768px) { :deep(.p-tree-node-toggle-button) { width: 32px; height: 32px; } :deep(.p-tree) { padding: 4px; } :deep(.p-tree-node-children) { padding-left: 16px; } .pt-row { min-height: 40px; } }
</style>
