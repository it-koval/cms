<script setup>
// Prototype P3 / SPEC 1.4.2 U2 (and P-M1): the media folder tree on PrimeVue Tree.
//   Tree shows, selects, opens and moves folders (validate-drop, first node-drop only, accept() never called);
//   dropping FILES (plain tiles, not a Tree node) on a row is ours: dragover/dragleave/drop on the root element of the slot `#default` (`.ft-lab`), which fills the whole row.
// Folder rules (SPEC 4.8.2): «All files» (`__all`) is neither dragged nor a target; «No folder» (`__none`) takes a folder only at dropPosition 0 (parent becomes null);
//   dropPosition -1 / 1 are ignored; a folder is not moved into itself or its own branch; nothing moves without canEdit.
// No api here: the prototype emits `move-folder({ id, parentId })`, `drop-files(ids, folderId|null)`, `update:modelValue`, `invalid(reason)`.
import { computed, markRaw, ref } from 'vue'
import Tree from 'primevue/tree'
import Badge from 'primevue/badge'
import * as T from '@/components/ui/treeOps.js'
import { FILES, readDrag } from '@/components/media/mediaDrag.js'

const props = defineProps({
  folders: { type: Array, default: () => [] },
  total: { type: Number, default: 0 },
  unfiled: { type: Number, default: 0 },
  modelValue: { type: String, default: '' },
  canEdit: { type: Boolean, default: false },
})
const emit = defineEmits(['update:modelValue', 'drop-files', 'move-folder', 'invalid'])

const tree = computed(() => T.nest([...props.folders].sort((a, b) => (a.position || 0) - (b.position || 0))))
const nodes = computed(() => {
  const walk = (list) => list.map((f) => markRaw({
    key: f.id, label: f.name, data: { count: f.files, parentId: f.parentId || null, position: f.position }, children: walk(f.children),
  }))
  return [
    markRaw({ key: '__all', label: 'All files', data: { count: props.total }, draggable: false, droppable: false }),
    markRaw({ key: '__none', label: 'No folder', data: { count: props.unfiled }, draggable: false }), // droppable stays true: it takes a folder (parent becomes null)
    ...walk(tree.value),
  ]
})
const expanded = ref(Object.fromEntries(props.folders.filter((f) => props.folders.some((k) => k.parentId === f.id)).map((f) => [f.id, true])))
const selected = computed(() => ({ [props.modelValue === '' ? '__all' : props.modelValue === 'none' ? '__none' : props.modelValue]: true }))
const fromKey = (k) => (k === '__all' ? '' : k === '__none' ? 'none' : k)

const flat = (list) => list.flatMap((n) => [n.id, ...flat(n.children)])
const branch = (id) => { const at = T.find(tree.value, id); return at ? [id, ...flat(at.node.children)] : [id] } // a folder and everything below it
const byId = computed(() => new Map(props.folders.map((f) => [f.id, f])))

/* ---------- folders moved by Tree ---------- */
let treeDrag = false
function onNodeDrop(e) {
  if (!props.canEdit) return // the guard comes first (the draggable-nodes switch is the second line)
  if (typeof e.accept !== 'function' || !e.dragNode || !e.dropNode) return // only the first event; accept() is never called
  const id = e.dragNode.key
  const drop = e.dropNode.key
  if (id.startsWith('__') || drop === '__all' || e.dropPosition !== 0) return // -1 / 1 are ignored until the owner approves ordering
  const parentId = drop === '__none' ? null : drop
  if (parentId && (parentId === id || branch(id).includes(parentId))) { emit('invalid', 'A folder cannot go into itself'); return }
  if (((byId.value.get(id) || {}).parentId || null) === parentId) return
  emit('move-folder', { id, parentId })
}

/* ---------- files dropped on a row (ours, in the slot) ---------- */
const over = ref('')
const isFiles = (e) => !!e.dataTransfer && [...e.dataTransfer.types].includes(FILES)
function onFilesOver(e, node) {
  if (!props.canEdit || !isFiles(e) || node.key === '__all') return // anything else goes on to Tree
  e.preventDefault()
  e.stopPropagation() // Tree would answer dropEffect «none» for a drag it does not know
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
  emit('drop-files', d.payload, node.key === '__none' ? null : node.key)
}

const pt = computed(() => ({
  nodeContent: ({ context }) => ({
    // Tree answers «copy» to its own drags; a folder is MOVED: say it (never over a place Tree refused)
    onDragover: (e) => { if (treeDrag && e.dataTransfer && e.dataTransfer.dropEffect !== 'none') e.dataTransfer.dropEffect = 'move' },
    class: over.value === String(context.node.key) ? 'ft-over' : '',
  }),
  nodeLabel: { class: 'ft-label' },
  nodeToggleButton: ({ context }) => ({ 'aria-label': `${context.expanded ? 'Collapse' : 'Expand'} ${context.node.label}` }),
}))
</script>

<template>
  <div class="ft" @dragstart="treeDrag = true" @dragend="treeDrag = false">
    <Tree
      :value="nodes" selection-mode="single" :selection-keys="selected" v-model:expanded-keys="expanded" :draggable-nodes="canEdit" :droppable-nodes="canEdit" :validate-drop="true"
      aria-label="Folders" :pt="pt" @node-select="(n) => emit('update:modelValue', fromKey(n.key))" @node-drop="onNodeDrop"
    >
      <template #nodeicon />
      <template #default="{ node }">
        <div :class="['ft-lab', { drop: over === node.key }]" :data-key="node.key" @dragover="onFilesOver($event, node)" @dragleave="onFilesLeave(node)" @drop="onFilesDrop($event, node)">
          <i :class="['pi', node.key === '__all' ? 'pi-images' : 'pi-folder']" aria-hidden="true" />
          <span class="nm">{{ node.label }}</span>
          <Badge :value="node.data.count" severity="secondary" />
        </div>
      </template>
    </Tree>
  </div>
</template>

<style scoped>
.ft-lab { display: flex; align-items: center; gap: 8px; flex: 1; min-width: 0; min-height: 44px; }
.ft-lab .nm { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
:deep(.p-tree-node-label.ft-label) { flex: 1; min-width: 0; padding: 0; }
:deep(.p-tree-node-toggle-button) { width: 44px; height: 44px; }
.ft-lab.drop { outline: 2px solid var(--p-primary-color); outline-offset: -2px; background: var(--p-highlight-background); border-radius: 6px; }
@media (min-width: 768px) { .ft-lab { min-height: 32px; } :deep(.p-tree-node-toggle-button) { width: 32px; height: 32px; } }
</style>
