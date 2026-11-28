<script setup>
// The folders of the media library: «Все файлы», «Без папки» and the folders (nested, collapsible), on PrimeVue Tree (SPEC 4.8.2, 13.4 В3, 13.6 У2).
//   Tree shows, selects, opens and gives the keyboard (draggable-nodes and droppable-nodes are off: it never starts or accepts a drag of its own).
//   A folder is moved by the HANDLE in the node slot (useSortableTree: pointer events, zones before / inside / after, Escape) or with Alt + the arrows on the focused row
//   (the handle itself is not a tab stop): Alt + Up / Down the order, Alt + Right inside the brother above, Alt + Left out of the parent. Every move is PATCH { parentId, position }.
//   «Переместить в…» in the menu of a folder does the same for the keyboard and the finger, with a dialog.
//   FILES (the tiles of the grid, HTML5 drag, mediaDrag.js) are taken by the root of the same slot (.ft-lab).
// With the right to edit: create (also inside a folder), rename, move, delete. A folder with files or folders inside is deleted together with moving them elsewhere.
// Props: folders [{ id, parentId, name, position, files }], total, unfiled, modelValue (the open folder: '' all files, 'none' no folder, or an id).
// Emits: update:modelValue; changed (the tree must be loaded again); drop-files (ids, folderId|null).
import { computed, markRaw, nextTick, ref, watch } from 'vue'
import Tree from 'primevue/tree'
import Badge from 'primevue/badge'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import Dialog from 'primevue/dialog'
import Select from 'primevue/select'
import { api } from '@/api/index.js'
import Icon from '@/components/ui/Icon.vue'
import ActionMenu from '@/components/ui/ActionMenu.vue'
import { useLayer } from '@/components/ui/overlayStack.js'
import { flattenTree, useSortableTree } from '@/components/ui/useSortableTree.js'
import * as T from '@/components/ui/treeOps.js'
import { useToast } from '@/components/ui/useToast.js'
import { useConfirm } from '@/components/ui/useConfirm.js'
import { tip } from '@/primevue/tip.js'
import { FILES, readDrag } from './mediaDrag.js'
import { t } from '@/i18n/index.js'

const ALL = '__all'
const NONE = '__none'
const NEW = '__new:'
const props = defineProps({
  folders: { type: Array, default: () => [] },
  total: { type: Number, default: 0 },
  unfiled: { type: Number, default: 0 },
  modelValue: { type: String, default: '' },
  canEdit: { type: Boolean, default: false },
})
const emit = defineEmits(['update:modelValue', 'changed', 'drop-files'])
const toast = useToast()
const confirm = useConfirm()

const scroller = ref(null)
const menu = ref(null)
const menuFolder = ref(null)
const editing = ref(null) // { id, parentId, name } id null: a new folder
const over = ref('') // the row a drag of files is over: a folder id or NONE
const removing = ref(null) // the folder asked about in the «куда перенести» dialog
const moveTo = ref('root')
const moving = ref(null) // the folder asked about in the «Переместить в…» dialog
const moveDest = ref('root')
const busy = ref(false)
const input = ref(null)

const byParent = computed(() => {
  const map = new Map()
  for (const f of props.folders) {
    const key = f.parentId || ''
    if (!map.has(key)) map.set(key, [])
    map.get(key).push(f)
  }
  return map
})
const byId = computed(() => new Map(props.folders.map((f) => [f.id, f])))
/** The folders as a nested tree in the order the server keeps ({ id, name, files, children }). */
const build = () => {
  const walk = (list) => list.map((f) => ({ id: f.id, name: f.name, files: f.files, children: walk(f.children || []) }))
  return walk(T.nest([...props.folders].sort((a, b) => (a.position || 0) - (b.position || 0))))
}
const local = ref(build())
// the composable sees one tree: «Без папки» is its virtual root, the folders are its children
const virtual = computed(() => [{ id: NONE, name: t('forms.no_folder'), children: local.value }])
const sortable = computed(() => new Map(flattenTree(virtual.value).filter((r) => r.node.id !== NONE).map((r) => [r.node.id, r.node])))

const branchIds = () => new Set(props.folders.filter((f) => f.parentId).map((f) => f.parentId))
let known = branchIds()
const expanded = ref(Object.fromEntries([...known].map((id) => [id, true]))) // by default everything is open
watch(() => props.folders, () => {
  local.value = build()
  // a folder that became a branch since the last look opens (the new child must be seen); what the person closed stays closed
  const next = branchIds()
  const fresh = [...next].filter((id) => !known.has(id))
  known = next
  if (fresh.length) expanded.value = { ...expanded.value, ...Object.fromEntries(fresh.map((id) => [id, true])) }
})
const open = (id) => { if (id && !expanded.value[id]) expanded.value = { ...expanded.value, [id]: true } }

const choose = (key) => emit('update:modelValue', key)
const onSelect = (node) => { if (!node.key.startsWith(NEW)) choose(node.key === ALL ? '' : node.key === NONE ? 'none' : node.key) }

/** Ids of a folder and everything below it. */
function branch(id) {
  const out = [id]
  for (const k of byParent.value.get(id) || []) out.push(...branch(k.id))
  return out
}
const depthOf = (id) => { let n = 0; for (let f = byId.value.get(id); f; f = byId.value.get(f.parentId)) n++; return n }
const label = (f) => '— '.repeat(Math.max(0, depthOf(f.id) - 1)) + f.name
/** «В корень» and the folders in tree order with the depth shown by dashes, minus the branch of `skipId` (a folder cannot go into itself). */
const targetsWithout = (skipId) => {
  const gone = new Set(skipId ? branch(skipId) : [])
  const out = [{ id: 'root', label: t('forms.tree_move_root') }]
  const walk = (list) => { for (const f of list) { if (!gone.has(f.id)) { out.push({ id: f.id, label: label(f) }); walk(f.children) } } }
  walk(local.value)
  return out
}

// ---- the layers: the dialog of a delete and the dialog of a move (Escape closes the top one; Dialog gives the focus back itself)
const removeLayer = useLayer({ close: () => { removing.value = null }, initial: '[data-initial]', restoreFocus: false })
const moveLayer = useLayer({ close: () => { moving.value = null }, initial: '[data-initial]', restoreFocus: false })

// the focus goes back to the menu button of the folder after its dialog closes (Cancel, Escape, success: the same way); a folder that is gone leaves it where it is
const actOf = (id) => labOf(id)?.querySelector('.ft-act')
const backTo = async (id) => { await nextTick(); await new Promise((r) => setTimeout(r, 0)); const b = actOf(id); if (b && !scroller.value?.contains(document.activeElement)) b.focus() }
watch(removing, (now, was) => { if (!now && was) backTo(was.id) })
watch(moving, (now, was) => { if (!now && was) backTo(was.id) })

// ---- create / rename
async function startEdit(f, parentId = null) {
  if (parentId) open(parentId)
  editing.value = f ? { id: f.id, parentId: f.parentId, name: f.name } : { id: null, parentId, name: '' }
  await nextTick()
  const el = input.value && (Array.isArray(input.value) ? input.value[0] : input.value)
  const field = el && (el.$el || el)
  if (field) { field.focus(); field.select() }
}
async function saveEdit() {
  const e = editing.value
  if (!e || busy.value) return
  const name = e.name.trim()
  if (!name) { editing.value = null; return }
  busy.value = true
  try {
    if (e.id) {
      const old = byId.value.get(e.id)
      if (!old || old.name !== name) await api.media.updateFolder(e.id, { name })
    } else {
      const f = await api.media.createFolder(name, e.parentId)
      choose(f.id)
    }
    editing.value = null
    emit('changed')
  } catch (err) {
    toast.error(err.message || t('forms.tree_save_failed'))
  } finally {
    busy.value = false
  }
}
const cancelEdit = () => { editing.value = null }

// ---- delete
async function askRemove(f) {
  const kids = (byParent.value.get(f.id) || []).length
  if (!f.files && !kids) {
    const ok = await confirm({ title: t('forms.tree_delete_empty_title'), message: t('forms.tree_delete_empty', { name: f.name }), confirmLabel: t('forms.delete'), danger: true })
    if (ok) await doRemove(f, '')
    return
  }
  moveTo.value = f.parentId || 'root'
  removing.value = f
}
async function doRemove(f, target) {
  busy.value = true
  try {
    await api.media.removeFolder(f.id, target)
    if (props.modelValue === f.id) choose(target && target !== 'root' ? target : '')
    removing.value = null
    toast.show(t('forms.tree_deleted', { name: f.name }))
    emit('changed')
  } catch (err) {
    toast.error(err.message || t('forms.tree_delete_failed'))
  } finally {
    busy.value = false
  }
}
const removeOptions = computed(() => (removing.value ? targetsWithout(removing.value.id) : []))
const removeText = computed(() => {
  const f = removing.value
  if (!f) return ''
  const kids = (byParent.value.get(f.id) || []).length
  const parts = []
  if (f.files) parts.push(t('forms.tree_files', { count: f.files }))
  if (kids) parts.push(t('forms.tree_folders', { count: kids }))
  return t('forms.tree_remove_text', { name: f.name, what: parts.join(t('forms.list_and')) })
})

// ---- moving a folder: the server gets { parentId, position } one request after another (the order of the requests is the order of the moves)
let queue = Promise.resolve()
let pending = 0
function send(id, patch) {
  pending++
  const run = queue.then(() => api.media.updateFolder(id, patch))
  queue = run.then(() => true, (err) => { toast.error(err.message || t('forms.tree_move_failed')); return false }).then((ok) => {
    pending--
    if (!ok || !pending) emit('changed') // a failed move: the tree as the server has it; otherwise once, when the last request is through
  })
  return queue
}
function moveFolder({ id, parentId, position }) {
  if (!props.canEdit) return undefined
  if (parentId && branch(id).includes(parentId)) { toast.error(t('forms.tree_into_self')); return undefined } // the composable never offers it: a safety net
  return send(id, { parentId, position })
}

// A node that gets a new parent is drawn again by Tree (its key sits under another branch), so the focus on its row or handle is lost: put it back, and open the new parent.
const labOf = (id) => scroller.value && [...scroller.value.querySelectorAll('.ft-lab')].find((el) => el.dataset.key === String(id))
function keepFocus(id, parentId) {
  const at = document.activeElement
  const lab = labOf(id)
  const had = !!lab && scroller.value.contains(at) && (at === lab.closest('[role="treeitem"]') || lab.contains(at))
  const onHandle = had && lab.contains(at)
  if (parentId) open(parentId)
  if (!had) return
  nextTick(() => {
    const now = document.activeElement
    if (now && scroller.value?.contains(now) && now !== document.body) return
    const next = labOf(id)
    ;(onHandle ? next?.querySelector('.ft-grip') : next?.closest('[role="treeitem"]'))?.focus()
  })
}

// .ft itself does not scroll: the box that does is the card of the desktop sidebar or the content of the phone sheet (the nearest ancestor with overflow auto / scroll)
function scrollParent() {
  for (let el = scroller.value?.parentElement; el && el !== document.body; el = el.parentElement) {
    const o = getComputedStyle(el).overflowY
    if (o === 'auto' || o === 'scroll') return el
  }
  return scroller.value?.closest('.p-drawer-content, .ml-tree') || scroller.value
}

const sort = useSortableTree({
  tree: virtual,
  scrollEl: scrollParent,
  onChange(next, move) {
    const root = next.find((n) => n.id === NONE)
    if (!move) { // Escape after keyboard moves: `next` is the tree as it was; the server gets back only what differs
      const before = new Map(flattenTree(local.value).map((r) => [r.node.id, r]))
      local.value = (root || { children: [] }).children
      for (const r of flattenTree(local.value)) {
        const was = before.get(r.node.id)
        if (!was || was.parentId !== r.parentId || was.index !== r.index) send(r.node.id, { parentId: r.parentId, position: r.index })
      }
      return
    }
    if (!props.canEdit) return
    if (!root || next.length > 1) return // placed beside the virtual root (before / after «Без папки», outdent of a top-level folder): means nothing
    local.value = root.children
    const at = flattenTree(local.value).find((r) => r.node.id === move.id)
    if (!at) return
    keepFocus(move.id, at.parentId)
    moveFolder({ id: move.id, parentId: at.parentId, position: at.index })
  },
})

const keyOfRow = (row) => row.querySelector('.ft-lab')?.dataset.key
// Alt + the arrows on a focused row (the handle is not a tab stop): taken in the capture phase, before Tree moves the focus with the same arrows
function onRowKeydown(e) {
  const row = e.target
  if (!props.canEdit || row?.getAttribute?.('role') !== 'treeitem') return
  if (!e.altKey && e.key !== 'Escape') return
  const node = sortable.value.get(keyOfRow(row))
  if (!node) return
  sort.rowProps(node).onKeydown(e)
  if (e.defaultPrevented) e.stopPropagation()
}
// the keyboard undo lives while the focus stays on the node; when it leaves the row and its handle, the undo is dropped
function onRowFocusout(e) {
  const row = e.target
  if (row?.getAttribute?.('role') !== 'treeitem') return
  const key = keyOfRow(row)
  const node = sortable.value.get(key)
  if (!node) return
  setTimeout(() => {
    const lab = labOf(key)
    const at = document.activeElement
    if (lab && (lab.closest('[role="treeitem"]') === at || lab.contains(at))) return
    sort.rowProps(node).onBlur()
  }, 0)
}

// ---- «Переместить в…»
function askMove(f) {
  moveDest.value = f.parentId || 'root'
  moving.value = f
}
const moveOptions = computed(() => (moving.value ? targetsWithout(moving.value.id) : []))
let refocusId = null
watch(() => props.folders, async () => {
  const id = refocusId
  if (id === null) return
  refocusId = null
  await nextTick()
  const at = document.activeElement
  if (at && at !== document.body && !scroller.value?.contains(at)) return // the person has gone elsewhere: nothing is taken from them
  const target = labOf(id)?.closest('[role="treeitem"]') || actOf(id) || scroller.value?.querySelector('[role="treeitem"]')
  target?.focus()
})
async function doMove() {
  const f = moving.value
  if (!f || busy.value) return
  const parentId = moveDest.value === 'root' ? null : moveDest.value
  if ((f.parentId || null) === parentId) { moving.value = null; return } // nothing changes
  busy.value = true
  try {
    await api.media.updateFolder(f.id, { parentId })
    open(parentId)
    moving.value = null
    toast.show(t('forms.tree_moved', { name: f.name }))
    refocusId = f.id // the parent loads the tree again and the row of the moved folder is drawn anew: the focus is put back when the new folders arrive
    emit('changed')
  } catch (err) {
    toast.error(err.message || t('forms.tree_move_failed'))
  } finally {
    busy.value = false
  }
}

// ---- the menu of a folder
const menuModel = computed(() => {
  const f = menuFolder.value
  if (!f) return []
  return [
    { label: t('forms.tree_new_nested'), icon: 'plus', command: () => startEdit(null, f.id) },
    { label: t('forms.tree_rename'), icon: 'edit', command: () => startEdit(f) },
    { label: t('forms.tree_move_in'), icon: 'folder', command: () => askMove(f) },
    { separator: true },
    { label: t('forms.delete'), icon: 'trash', class: 'itk-danger', command: () => askRemove(f) },
  ]
})
const menuOpen = ref(false)
function openMenu(event, key) {
  menuFolder.value = byId.value.get(key)
  menu.value?.toggle(event)
}
// the button of a row stays shown (and so focusable) while its menu or one of its dialogs is open: the focus must have a place to go back to
const activeKey = computed(() => (menuOpen.value && menuFolder.value?.id) || moving.value?.id || removing.value?.id || '')

// ---- the nodes of Tree
const nodes = computed(() => {
  const fresh = (parent) => markRaw({ key: NEW + (parent || ''), label: '', data: { count: 0 }, selectable: false, draggable: false, droppable: false })
  const add = editing.value && editing.value.id === null ? editing.value.parentId : undefined
  const walk = (list) => list.map((f) => {
    const kids = walk(f.children)
    if (add === f.id) kids.unshift(fresh(f.id))
    return markRaw({ key: f.id, label: f.name, data: { count: f.files }, children: kids })
  })
  const tail = walk(local.value)
  if (add === null) tail.unshift(fresh(null))
  return [
    markRaw({ key: ALL, label: t('forms.tree_all'), data: { count: props.total }, draggable: false, droppable: false }),
    markRaw({ key: NONE, label: t('forms.no_folder'), data: { count: props.unfiled }, draggable: false, droppable: false }),
    ...tail,
  ]
})
const selected = computed(() => ({ [props.modelValue === '' ? ALL : props.modelValue === 'none' ? NONE : props.modelValue]: true }))
const isFolder = (key) => key !== ALL && key !== NONE && !key.startsWith(NEW)
const renaming = (node) => !!editing.value && editing.value.id !== null && editing.value.id === node.key
const adding = (node) => node.key.startsWith(NEW)

// ---- files dropped on a row (HTML5, in the slot)
const isFiles = (e) => !!e.dataTransfer && [...e.dataTransfer.types].includes(FILES)
function onFilesOver(e, node) {
  if (!props.canEdit || !isFiles(e) || node.key === ALL || adding(node)) return
  e.preventDefault()
  e.stopPropagation()
  e.dataTransfer.dropEffect = 'move'
  over.value = node.key
}
const onFilesLeave = (node) => { if (over.value === node.key) over.value = '' }
function onFilesDrop(e, node) {
  over.value = ''
  if (!props.canEdit || !isFiles(e) || node.key === ALL || adding(node)) return
  const d = readDrag(e)
  if (!d || d.type !== FILES) return
  e.preventDefault()
  e.stopPropagation()
  emit('drop-files', d.payload, node.key === NONE ? null : node.key)
}

// ---- the mark of a folder move
function mark(key) {
  const d = sort.drop.value
  if (!d || d.id !== key) return ''
  return key === NONE ? 'inside' : d.zone // before / after «Без папки» is ignored, so only «inside» is shown there
}
const pt = {
  nodeContent: { class: 'ft-content' },
  nodeLabel: { class: 'ft-label' },
  nodeToggleButton: ({ context }) => ({ 'aria-label': context.expanded ? t('forms.tree_collapse') : t('forms.tree_expand') }),
}
</script>

<template>
  <div ref="scroller" class="ft" @keydown.capture="onRowKeydown" @focusout="onRowFocusout">
    <div class="ft-h">
      <span>{{ t('forms.tree_title') }}</span>
      <Button v-if="canEdit" v-tooltip.bottom="tip(t('forms.tree_new'))" variant="text" severity="secondary" rounded size="small" :aria-label="t('forms.tree_new')" @click="startEdit(null, null)">
        <template #icon><Icon name="plus" size="s16" /></template>
      </Button>
    </div>

    <Tree
      v-model:expanded-keys="expanded" :value="nodes" selection-mode="single" :selection-keys="selected" :draggable-nodes="false" :droppable-nodes="false"
      :aria-label="t('forms.tree_aria')" :pt="pt" @node-select="onSelect"
    >
      <template #nodeicon />
      <template #default="{ node }">
        <div
          :ref="node.key === ALL || adding(node) ? undefined : sort.setItemRef(node.key)"
          :class="['ft-lab', { drop: over === node.key, 'is-dragging': sort.dragId.value === node.key }, mark(node.key) && `mk-${mark(node.key)}`]"
          :data-key="node.key" @dragover="onFilesOver($event, node)" @dragleave="onFilesLeave(node)" @drop="onFilesDrop($event, node)"
        >
          <Button
            v-if="canEdit && sortable.has(node.key)" class="ft-grip" type="button" variant="text" severity="secondary" size="small" tabindex="-1"
            v-bind="sort.handleProps(sortable.get(node.key))" @click.stop
          >
            <template #icon><Icon name="grip" size="s16" /></template>
          </Button>
          <Icon :name="node.key === ALL ? 'image' : 'folder'" size="s16" />
          <span v-if="adding(node) || renaming(node)" class="ft-edit" @click.stop @keydown.stop>
            <InputText
              ref="input" v-model="editing.name" maxlength="120" size="small" fluid autocomplete="off" :placeholder="adding(node) ? t('forms.tree_name') : undefined"
              :aria-label="adding(node) ? t('forms.tree_new_name') : t('forms.tree_renamed_name')" @keydown.enter.prevent="saveEdit" @keydown.esc.prevent="cancelEdit" @blur="saveEdit"
            />
          </span>
          <template v-else>
            <span class="nm">{{ node.label }}</span>
            <Badge :value="node.data.count" severity="secondary" />
            <Button
              v-if="canEdit && isFolder(node.key)" :class="['ft-act', { 'is-active': activeKey === node.key }]" type="button" variant="text" severity="secondary" rounded size="small" aria-haspopup="menu"
              :aria-label="t('forms.tree_actions', { name: node.label })" @click.stop="openMenu($event, node.key)" @keydown.stop
            >
              <template #icon><Icon name="more" size="s16" /></template>
            </Button>
          </template>
        </div>
      </template>
    </Tree>

    <p v-if="!folders.length && !editing" class="ft-empty muted">{{ canEdit ? t('forms.tree_empty_edit') : t('forms.tree_empty') }}</p>
    <div class="ft-live" role="status" aria-live="polite" data-testid="ft-live">{{ sort.liveMessage.value }}</div>

    <ActionMenu v-if="canEdit" ref="menu" :label="t('forms.tree_menu')" :model="menuModel" @show="menuOpen = true" @hide="menuOpen = false" />

    <Dialog
      :visible="!!removing" v-bind="removeLayer.bind" :header="t('forms.tree_remove_title')" modal dismissable-mask :close-on-escape="false" :style="{ width: '460px' }"
      @update:visible="(v) => !v && (removing = null)"
    >
      <p class="ft-p">{{ removeText }}</p>
      <div class="ft-sel">
        <label id="ft-move_l" for="ft-move">{{ t('forms.tree_move_to') }}</label>
        <Select v-model="moveTo" label-id="ft-move" aria-labelledby="ft-move_l" :options="removeOptions" option-label="label" option-value="id" append-to="body" fluid />
      </div>
      <template #footer>
        <Button severity="secondary" variant="outlined" data-initial :label="t('forms.cancel')" @click="removing = null" />
        <Button severity="danger" :loading="busy" :label="t('forms.tree_move_delete')" @click="doRemove(removing, moveTo)">
          <template #icon><Icon name="trash" size="s14" /></template>
        </Button>
      </template>
    </Dialog>

    <Dialog
      :visible="!!moving" v-bind="moveLayer.bind" :header="t('forms.tree_move_title')" modal dismissable-mask :close-on-escape="false" :style="{ width: '460px' }"
      @update:visible="(v) => !v && (moving = null)"
    >
      <p class="ft-p">{{ moving ? t('forms.tree_move_text', { name: moving.name }) : '' }}</p>
      <div class="ft-sel">
        <Select v-model="moveDest" :aria-label="t('forms.tree_move_to')" :options="moveOptions" option-label="label" option-value="id" append-to="body" fluid />
      </div>
      <template #footer>
        <Button severity="secondary" variant="outlined" data-initial :label="t('forms.cancel')" @click="moving = null" />
        <Button :loading="busy" :label="t('forms.tree_move_ok')" @click="doMove" />
      </template>
    </Dialog>
  </div>
</template>

<style scoped>
.ft{position:relative;display:flex;flex-direction:column;gap:1px;padding:10px 8px 14px}
.ft-h{display:flex;align-items:center;justify-content:space-between;padding:2px 4px 6px 8px;font-size:var(--t-xs);font-weight:650;letter-spacing:.04em;text-transform:uppercase;color:var(--ink-3)}
.ft-lab{position:relative;display:flex;align-items:center;gap:8px;flex:1;min-width:0;min-height:44px;border-radius:var(--r)}
.ft-lab .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ft-edit{flex:1;min-width:0}
.ft-grip.p-button{flex:none;width:36px;min-height:44px;padding:0;touch-action:none;color:var(--ink-3)}
.ft-act.p-button{flex:none;opacity:0}
/* the menu button of a row shows on hover and focus, while its menu or dialog is open, always on a touch screen and on a phone;
   it is hidden with opacity, never display:none, so it stays a focus target (the focus goes back to it after the menu and the dialogs) */
.ft-content:hover .ft-act.p-button,.ft-content:focus-within .ft-act.p-button,.ft-act.p-button:focus-visible,.ft-act.p-button.is-active{opacity:1}
/* the focus of the keyboard sits on the ROW (the li of Tree), not inside its content: the button must show then too */
:deep(.p-tree-node:focus-visible > .p-tree-node-content) .ft-act.p-button{opacity:1}
@media (hover:none),(max-width:767px){.ft-act.p-button{opacity:1}}
.ft-lab.drop,.ft-lab.mk-inside{outline:2px solid var(--p-primary-color);outline-offset:-2px;background:var(--p-highlight-background);border-radius:6px}
.ft-lab.mk-before::before,.ft-lab.mk-after::after{content:'';position:absolute;left:0;right:0;height:3px;background:var(--p-primary-color);border-radius:2px;pointer-events:none}
.ft-lab.mk-before::before{top:-2px}
.ft-lab.mk-after::after{bottom:-2px}
.ft-lab.is-dragging{opacity:.55}
:deep(.p-tree){padding:0;background:none;border:0}
:deep(.p-tree-node-label.ft-label){flex:1;min-width:0;padding:0}
:deep(.p-tree-node-toggle-button){width:44px;height:44px}
.ft-empty{font-size:var(--t-sm);padding:8px;line-height:1.4}
.ft-live{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.ft-p{margin:0 0 10px;line-height:1.45}
.ft-sel{display:flex;flex-direction:column;gap:6px}
@media (min-width:768px){.ft-lab{min-height:32px}.ft-grip.p-button{min-height:28px}:deep(.p-tree-node-toggle-button){width:32px;height:32px}}
@media (max-width:767px){.ft{padding:0 0 8px}}
</style>
