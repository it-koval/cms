<script setup>
// Review prototype P3 / SPEC 13.4 В3 (owner-approved, priority): the media folder tree WITHOUT HTML5 drag-and-drop for folders.
//   PrimeVue Tree shows, selects, opens and gives the keyboard (draggable-nodes=false, droppable-nodes=false: it never starts or accepts a drag).
//   A folder is moved by the HANDLE in the node slot, with useSortableTree from ../sortable (pointer events: mouse, finger, pen; zones before / inside / after;
//   arrows on the handle; Escape), and the result is { id, parentId, position } for PATCH, as В3 wants.
//   FILES (plain tiles, HTML5 drag, mediaDrag.js) are taken by the root of the same slot (.ft-lab), exactly as in FolderTreeProto.vue.
// Rules (SPEC 4.8.2): «All files» (`__all`) is neither moved nor a target; «No folder» (`__none`) is the virtual root: a folder dropped INSIDE it becomes top-level (parentId null);
//   before / after «No folder» and «outdent» of a top-level folder mean nothing and are ignored; a folder never goes into itself or its branch (moveNode refuses); nothing moves without canEdit.
// Emits: update:modelValue, drop-files(ids, folderId|null), move-folder({ id, parentId, position }), restore(rows) (a keyboard undo: the whole order back), invalid(reason).
import { computed, markRaw, nextTick, ref, watch } from 'vue'
import Tree from 'primevue/tree'
import Badge from 'primevue/badge'
import * as T from '@/components/ui/treeOps.js'
import { FILES, readDrag } from '@/components/media/mediaDrag.js'
import { flattenTree, useSortableTree } from '../sortable/useSortableList.js'

const NONE = '__none'
const props = defineProps({
  folders: { type: Array, default: () => [] },
  total: { type: Number, default: 0 },
  unfiled: { type: Number, default: 0 },
  modelValue: { type: String, default: '' },
  canEdit: { type: Boolean, default: false },
})
const emit = defineEmits(['update:modelValue', 'drop-files', 'move-folder', 'restore', 'invalid'])

const build = () => {
  const walk = (list) => list.map((f) => ({ id: f.id, name: f.name, files: f.files, children: walk(f.children || []) }))
  return walk(T.nest([...props.folders].sort((a, b) => (a.position || 0) - (b.position || 0))))
}
const local = ref(build())
watch(() => props.folders, () => { local.value = build() })
// the composable sees one tree: «No folder» is its virtual root, the folders are its children
const virtual = computed(() => [{ id: NONE, name: 'No folder', children: local.value }])
const byId = computed(() => new Map(flattenTree(virtual.value).map((r) => [r.node.id, r.node])))

const scroller = ref(null)
const expanded = ref(Object.fromEntries(props.folders.filter((f) => props.folders.some((k) => k.parentId === f.id)).map((f) => [f.id, true])))
// A node that gets a new parent is drawn again by Tree (its key sits under another branch), so the focus on its handle is lost: put it back, and open the new parent.
function keepFocus(id, parentId) {
  const at = document.activeElement
  const had = scroller.value && at && scroller.value.contains(at) && at.closest('[data-key]')?.dataset.key === String(id)
  if (parentId) expanded.value = { ...expanded.value, [parentId]: true }
  if (!had) return
  nextTick(() => {
    const now = document.activeElement
    if (now && scroller.value.contains(now) && now !== document.body) return
    scroller.value.querySelector(`.ft-lab[data-key="${id}"] .ft-grip`)?.focus()
  })
}
const sort = useSortableTree({
  tree: virtual,
  scrollEl: scroller,
  onChange(next, move) {
    if (!move) { // Escape after keyboard moves: `next` is the tree as it was
      local.value = (next.find((n) => n.id === NONE) || { children: [] }).children
      emit('restore', flattenTree(local.value).map((r) => ({ id: r.node.id, parentId: r.parentId, position: r.index })))
      return
    }
    const root = next.find((n) => n.id === NONE)
    if (!root || next.length > 1) return // placed beside the virtual root (before / after «No folder», outdent of a top-level folder): means nothing
    local.value = root.children
    const at = flattenTree(local.value).find((r) => r.node.id === move.id)
    if (!at) return
    keepFocus(move.id, at.parentId)
    emit('move-folder', { id: move.id, parentId: at.parentId, position: at.index })
  },
})

const nodes = computed(() => {
  const walk = (list) => list.map((f) => markRaw({ key: f.id, label: f.name, data: { count: f.files }, children: walk(f.children) }))
  return [
    markRaw({ key: '__all', label: 'All files', data: { count: props.total }, draggable: false, droppable: false }),
    markRaw({ key: NONE, label: 'No folder', data: { count: props.unfiled }, draggable: false, droppable: false }),
    ...walk(local.value),
  ]
})
const selected = computed(() => ({ [props.modelValue === '' ? '__all' : props.modelValue === 'none' ? NONE : props.modelValue]: true }))
const fromKey = (k) => (k === '__all' ? '' : k === NONE ? 'none' : k)

/* ---------- files dropped on a row (HTML5, in the slot) ---------- */
const over = ref('')
const isFiles = (e) => !!e.dataTransfer && [...e.dataTransfer.types].includes(FILES)
function onFilesOver(e, node) {
  if (!props.canEdit || !isFiles(e) || node.key === '__all') return
  e.preventDefault()
  e.stopPropagation()
  e.dataTransfer.dropEffect = 'move'
  over.value = node.key
}
const onFilesLeave = (node) => { if (over.value === node.key) over.value = '' }
function onFilesDrop(e, node) {
  over.value = ''
  if (!props.canEdit || !isFiles(e) || node.key === '__all') return
  const d = readDrag(e)
  if (!d || d.type !== FILES) return
  e.preventDefault()
  e.stopPropagation()
  emit('drop-files', d.payload, node.key === NONE ? null : node.key)
}

/* ---------- the mark of a folder move ---------- */
function mark(key) {
  const d = sort.drop.value
  if (!d || d.id !== key) return ''
  return key === NONE ? 'inside' : d.zone // before / after «No folder» is ignored, so only «inside» is shown there
}
const pt = {
  nodeContent: { class: 'ft-content' },
  nodeLabel: { class: 'ft-label' },
  nodeToggleButton: ({ context }) => ({ 'aria-label': `${context.expanded ? 'Collapse' : 'Expand'} ${context.node.label}` }),
}
</script>

<template>
  <div ref="scroller" class="ft">
    <Tree
      :value="nodes" selection-mode="single" :selection-keys="selected" v-model:expanded-keys="expanded" :draggable-nodes="false" :droppable-nodes="false"
      aria-label="Folders" :pt="pt" @node-select="(n) => emit('update:modelValue', fromKey(n.key))"
    >
      <template #nodeicon />
      <template #default="{ node }">
        <div
          :ref="node.key === '__all' ? undefined : sort.setItemRef(node.key)"
          :class="['ft-lab', { drop: over === node.key, 'is-dragging': sort.dragId.value === node.key }, mark(node.key) && `mk-${mark(node.key)}`]"
          :data-key="node.key" @dragover="onFilesOver($event, node)" @dragleave="onFilesLeave(node)" @drop="onFilesDrop($event, node)"
        >
          <button
            v-if="canEdit && byId.has(node.key) && node.key !== NONE" type="button" class="ft-grip" :aria-label="`Move ${node.label}`"
            v-bind="sort.handleProps(byId.get(node.key))" @click.stop
          ><i class="pi pi-bars" aria-hidden="true" /></button>
          <i :class="['pi', node.key === '__all' ? 'pi-images' : 'pi-folder']" aria-hidden="true" />
          <span class="nm">{{ node.label }}</span>
          <Badge :value="node.data.count" severity="secondary" />
        </div>
      </template>
    </Tree>
    <div class="ft-live" role="status" aria-live="polite" data-testid="ft-live">{{ sort.liveMessage.value }}</div>
  </div>
</template>

<style scoped>
.ft-lab { position: relative; display: flex; align-items: center; gap: 8px; flex: 1; min-width: 0; min-height: 44px; }
.ft-lab .nm { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ft-grip { flex: none; width: 32px; height: 36px; display: grid; place-items: center; border: 0; background: none; padding: 0; border-radius: 4px; color: var(--p-text-muted-color); cursor: grab; }
.ft-grip:focus-visible { color: var(--p-primary-color); background: var(--p-highlight-background); outline: 2px solid var(--p-primary-color); }
:deep(.p-tree-node-label.ft-label) { flex: 1; min-width: 0; padding: 0; }
:deep(.p-tree-node-toggle-button) { width: 44px; height: 44px; }
.ft-lab.drop, .ft-lab.mk-inside { outline: 2px solid var(--p-primary-color); outline-offset: -2px; background: var(--p-highlight-background); border-radius: 6px; }
.ft-lab.mk-before::before, .ft-lab.mk-after::after { content: ''; position: absolute; left: 0; right: 0; height: 3px; background: var(--p-primary-color); border-radius: 2px; pointer-events: none; }
.ft-lab.mk-before::before { top: -2px; }
.ft-lab.mk-after::after { bottom: -2px; }
.ft-lab.is-dragging { opacity: .55; }
.ft-live { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
@media (min-width: 768px) { .ft-lab { min-height: 32px; } :deep(.p-tree-node-toggle-button) { width: 32px; height: 32px; } }
</style>
