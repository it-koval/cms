<script setup>
// Медиатека: folder tree on the left; grid of photos and PDFs, search + type filter, upload (file input and drag-and-drop), details drawer.
// Uploads go through api.media.upload (into the open folder); «Где используется» is asked from the server for the file that is open (api.media.usage).
// Files go to a folder by dragging a tile onto the tree, or by ticking tiles and choosing «Перенести в…». The open folder is kept in ?folder= ('' all, 'none' no folder, or an id).
// RIGHTS (area media): without «Править» there is no upload (button and drop zone), no folders work and no moving, and the captions only read; without «Удалять» the drawer has no «Удалить».
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api } from '@/api/index.js'
import { thumbUrl, uploadLimit } from '@/utils/media.js'
import Icon from '@/components/ui/Icon.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Button from 'primevue/button'
import Card from 'primevue/card'
import Checkbox from 'primevue/checkbox'
import Drawer from 'primevue/drawer'
import FileUpload from 'primevue/fileupload'
import IconField from 'primevue/iconfield'
import InputIcon from 'primevue/inputicon'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import ProgressBar from 'primevue/progressbar'
import Select from 'primevue/select'
import Skeleton from 'primevue/skeleton'
import Tag from 'primevue/tag'
import Toolbar from 'primevue/toolbar'
import ListPager from '@/components/collections/list/ListPager.vue'
import { useListCursor } from '@/composables/useListCursor.js'
import MediaDrawer from '@/components/media/MediaDrawer.vue'
import { useMediaUsage } from '@/components/media/useMediaUsage.js'
import FolderTree from '@/components/media/FolderTree.vue'
import { FILES, hasDrag, startDrag } from '@/components/media/mediaDrag.js'
import { fileSize } from '@/components/media/fileSize.js'
import { useToast } from '@/components/ui/useToast.js'
import { can } from '@/stores/app.js'
import { useLayer } from '@/components/ui/overlayStack.js'
import { vp } from '@/utils/viewport.js'
import { t } from '@/i18n/index.js'

const canEdit = computed(() => can('media', 'edit'))
const limitText = computed(() => { const b = uploadLimit(); return b ? t('forms.media_limit', { size: fileSize(Math.floor(b / 1024)) }) : '' })
const toast = useToast()
const route = useRoute()
const router = useRouter()
const items = ref([])
const total = ref(0)
const page = ref(1)
const perPage = ref(50)
const tree = ref({ folders: [], total: 0, unfiled: 0, ratios: undefined })
const picked = ref([]) // ids ticked for moving
const moveTarget = ref(null) // the value of the «Перенести в…» list: null nothing chosen, 'none' the top level, or a folder id
const folder = computed({
  get: () => String(route.query.folder || ''),
  set: (v) => { router.replace({ query: { ...route.query, folder: v || undefined } }) },
})
const folderTitle = computed(() => (folder.value === 'none' ? t('forms.no_folder') : folder.value ? (tree.value.folders.find((f) => f.id === folder.value) || {}).name || t('forms.folder') : t('forms.tree_all')))
const loading = ref(true)
const replacing = ref(true)
const { cursors, position, accept, parameters } = useListCursor()
const loadError = ref('')
const q = ref('')
const type = ref('')
const selected = ref(null)
const selectedId = computed(() => selected.value?.id ?? null)
const { usage, usageError, retryUsage } = useMediaUsage(selectedId, (id) => api.media.usage(id))
const dragging = ref(false)
const progress = ref(null) // { done, total } while uploading
const fu = ref(null) // the FileUpload of «Загрузить»
const cam = ref(null) // the FileUpload of «Снять фото» (a phone)
const foldersOpen = ref(false) // a phone: the folder tree is a sheet
function chooseFolder(v) { folder.value = v; foldersOpen.value = false }
const foldersLayer = useLayer({ close: () => { foldersOpen.value = false }, scrollLock: true })
watch(() => vp.phone, (phone) => { if (!phone) foldersOpen.value = false }) // the sheet is a phone thing: a wider window closes it
const NBSP = String.fromCharCode(160) // an empty Select label keeps the height of a line
const typeOptions = computed(() => [
  { value: '', label: t('forms.media_type_any') },
  { value: 'img', label: t('forms.media_type_img') },
  { value: 'pdf', label: t('forms.media_type_pdf') },
])
// Select of PrimeVue turns '' into «nothing chosen»: the option with the value '' shows its label through the #value slot (SPEC 13.6 П4, variant A)
const typeShown = computed(() => typeOptions.value.find((o) => o.value === type.value)?.label)

const countText = computed(() => t('forms.media_count', { shown: items.value.length, total: total.value }))
const folderOptions = computed(() => {
  const kids = new Map()
  for (const f of tree.value.folders) {
    const k = f.parentId || ''
    if (!kids.has(k)) kids.set(k, [])
    kids.get(k).push(f)
  }
  const out = []
  const walk = (parent, depth) => { for (const f of kids.get(parent) || []) { out.push({ id: f.id, label: '— '.repeat(depth) + f.name }); walk(f.id, depth + 1) } }
  walk('', 0)
  return out
})

async function loadTree() {
  try {
    tree.value = await api.media.folders()
    if (folder.value && folder.value !== 'none' && !tree.value.folders.some((f) => f.id === folder.value)) folder.value = '' // the folder is gone
  } catch (e) {
    /* the files still show; the tree stays as it was */
  }
}
let seq = 0
let timer = null
async function load(replace = false) {
  const my = ++seq
  loading.value = true
  if (replace) replacing.value = true
  loadError.value = ''
  try {
    const paging = parameters()
    const result = await api.media.list({ q: q.value, type: type.value, folder: folder.value, page: page.value, perPage: perPage.value, ...paging })
    if (my !== seq) return
    const last = Math.max(1, Math.ceil(result.total / result.perPage))
    if (!result.items.length && (result.page > last || paging.cursor)) return go(Math.min(result.page, last), true)
    accept(result)
    items.value = result.items
    total.value = result.total
    const fresh = items.value.find((m) => m.id === selectedId.value)
    if (fresh) selected.value = fresh
    replacing.value = false
  } catch (e) {
    if (my === seq) loadError.value = e.message || t('forms.media_load_failed')
  } finally {
    if (my === seq) loading.value = false
  }
}
function go(next, reset = false) {
  clearTimeout(timer)
  position(next, reset)
  page.value = next
  return load(true)
}
function setPerPage(size) {
  perPage.value = size
  go(1, true)
}
watch(folder, () => { selected.value = null; picked.value = []; go(1, true) })
watch(type, () => go(1, true))
watch(q, () => {
  ++seq
  position(1, true)
  page.value = 1
  replacing.value = loading.value = true
  clearTimeout(timer)
  timer = setTimeout(() => go(1, true), 180)
})
onBeforeUnmount(() => { ++seq; clearTimeout(timer) })
onMounted(() => { loadTree(); load() })
const refresh = () => Promise.all([loadTree(), load()])

function onChanged(item) {
  const belongs = !folder.value || (item.folderId || 'none') === folder.value
  if (!belongs) picked.value = picked.value.filter((id) => id !== item.id)
  if (item.id === selectedId.value) {
    selected.value = belongs ? item : null
  }
  refresh()
}
const canUploadTo = computed(() => (folder.value && folder.value !== 'none' ? folder.value : null))
function reset() { q.value = ''; type.value = '' }

async function uploadFiles(list) {
  const files = [...(list || [])]
  if (!files.length) return
  progress.value = { done: 0, total: files.length }
  let ok = 0
  let last = null
  const fails = []
  for (const file of files) {
    try { last = await api.media.upload(file, canUploadTo.value); ok++ } catch (e) { fails.push({ name: file.name, message: e.message || t('forms.upload_failed') }) }
    progress.value = { ...progress.value, done: progress.value.done + 1 }
  }
  progress.value = null
  await Promise.all([loadTree(), page.value === 1 ? load() : go(1, true)])
  if (ok) toast.show(ok === 1 ? t('forms.media_uploaded_one', { name: last.name }) : t('forms.media_uploaded_many', { count: ok }))
  if (fails.length === 1) toast.error(t('forms.media_fail_one', { name: fails[0].name, message: fails[0].message }))
  else if (fails.length) toast.error(t('forms.media_fail_many', { count: fails.length, message: fails[0].message }))
  if (ok === 1 && !fails.length && last) selected.value = last // one new file: show its details
}
/** FileUpload (basic, custom upload): take a copy of the files, forget them at once (so the same file can be chosen again), then upload. */
function onUploader(event, which) {
  const list = [...(event.files || [])]
  ;(which === 'cam' ? cam : fu).value?.clear()
  uploadFiles(list)
}
// the button of a basic FileUpload listens to Enter only: Space opens the chooser too
const onSpace = (which) => (e) => { if (e.code === 'Space') (which === 'cam' ? cam : fu).value?.choose() }
const uploadButton = computed(() => ({ severity: 'primary', loading: !!progress.value, onKeyup: onSpace('fu') }))
const cameraButton = computed(() => ({ severity: 'secondary', variant: 'outlined', loading: !!progress.value, onKeyup: onSpace('cam') }))
const progressText = computed(() => (progress.value ? t('forms.media_progress', { current: Math.min(progress.value.done + 1, progress.value.total), total: progress.value.total }) : ''))
const progressPercent = computed(() => (progress.value ? Math.round((progress.value.done / progress.value.total) * 100) : 0))
function onDrop(e) {
  dragging.value = false
  uploadFiles(e.dataTransfer && e.dataTransfer.files)
}
const onEnter = (e) => { if (!hasDrag(e)) dragging.value = true }

async function onDeleted(id) {
  if (selectedId.value === id) selected.value = null
  picked.value = picked.value.filter((pickedId) => pickedId !== id)
  await refresh()
}

// ---- moving files between folders
function togglePick(id) {
  picked.value = picked.value.includes(id) ? picked.value.filter((x) => x !== id) : [...picked.value, id]
}
function onTileDrag(e, m) {
  startDrag(e, FILES, picked.value.includes(m.id) ? picked.value : [m.id])
}
async function moveFiles(ids, folderId) {
  if (!ids.length) return
  try {
    const r = await api.media.move(ids, folderId)
    const name = folderId ? (tree.value.folders.find((f) => f.id === folderId) || {}).name : ''
    const to = folderId ? name : t('forms.media_to_unfiled')
    const one = folderId && !name ? t('forms.media_moved_one_folder') : t('forms.media_moved_one', { to })
    const many = folderId && !name ? t('forms.media_moved_many_folder', { count: r.moved }) : t('forms.media_moved_many', { count: r.moved, to })
    toast.show(r.moved === 1 ? one : many)
    picked.value = []
    moveTarget.value = null
    await refresh()
  } catch (e) {
    moveTarget.value = null // the list does not roll back by itself: it must not show a folder the files did not reach
    toast.error(e.message || t('forms.media_move_failed'))
  }
}
const moveOptions = computed(() => [{ value: 'none', label: t('forms.no_folder') }, ...folderOptions.value.map((f) => ({ value: f.id, label: f.label }))])
/** The list «Перенести в…» chose `value`: null nothing, 'none' the top level, otherwise a folder id. The list is emptied after the move, so the same item can be chosen again. */
function moveChosen(value) {
  if (value === null || value === undefined) return
  moveFiles(picked.value, value === 'none' ? null : value)
}
function onTile(e, m) {
  if ((e.ctrlKey || e.metaKey) && canEdit.value) togglePick(m.id)
  else selected.value = m
}
</script>

<template>
  <div class="page">
    <div class="page-h">
      <div>
        <h1>{{ t('forms.media_title') }}</h1>
        <p class="sub">{{ t('forms.media_sub') }}</p>
      </div>
      <div class="actions">
        <FileUpload
          v-if="canEdit" ref="fu" mode="basic" custom-upload auto multiple :disabled="!!progress" :choose-label="vp.phone ? t('forms.media_upload_phone') : t('forms.media_upload')"
          :pt="{ input: { accept: 'image/*,.pdf,application/pdf', tabindex: -1 } }" :choose-button-props="uploadButton" @uploader="onUploader($event, 'fu')"
        >
          <template #chooseicon><Icon name="upload" size="s16" /></template>
        </FileUpload>
        <FileUpload
          v-if="canEdit && vp.phone" ref="cam" mode="basic" custom-upload auto :multiple="false" :disabled="!!progress" :choose-label="t('forms.media_camera')"
          :pt="{ input: { accept: 'image/*', capture: 'environment', tabindex: -1 } }" :choose-button-props="cameraButton" @uploader="onUploader($event, 'cam')"
        >
          <template #chooseicon><Icon name="image" size="s16" /></template>
        </FileUpload>
      </div>
    </div>

    <div class="ml">
      <Card v-if="!vp.phone" class="ml-tree">
        <template #content>
          <FolderTree :model-value="folder" :folders="tree.folders" :total="tree.total" :unfiled="tree.unfiled" :can-edit="canEdit" @update:model-value="(v) => (folder = v)" @changed="refresh" @drop-files="moveFiles" />
        </template>
      </Card>

      <Card class="ml-main" :aria-busy="loading">
        <template #content>
          <Toolbar class="ml-bar">
            <template #start>
              <h2 v-if="!vp.phone" class="ml-title">{{ folderTitle }}</h2>
              <Button v-else class="ml-folders" variant="outlined" severity="secondary" fluid aria-haspopup="dialog" @click="foldersOpen = true">
                <template #icon><Icon name="folder" size="s16" /></template>
                <span class="nm">{{ folderTitle }}</span>
                <Icon name="chevD" size="s14" />
              </Button>
            </template>
            <template #center>
              <IconField class="ml-find">
                <InputIcon><Icon name="search" size="s16" /></InputIcon>
                <InputText v-model="q" type="search" :placeholder="t('forms.media_search_placeholder')" :aria-label="t('forms.media_search')" autocomplete="off" fluid />
              </IconField>
            </template>
            <template #end>
              <Select v-model="type" :options="typeOptions" option-label="label" option-value="value" :aria-label="t('forms.media_type')" append-to="body">
                <template #value="{ placeholder }">{{ typeShown ?? placeholder ?? NBSP }}</template>
              </Select>
              <span class="num ml-count" aria-live="polite">{{ replacing ? '' : countText }}</span>
            </template>
          </Toolbar>

          <div v-if="canEdit && !vp.phone" :class="['drop', { on: dragging, busy: !!progress }]" @dragenter.prevent="onEnter" @dragover.prevent="onEnter" @dragleave.prevent="dragging = false" @drop.prevent="onDrop">
            <Button class="drop-pick" type="button" variant="text" severity="secondary" fluid :disabled="!!progress" @click="fu && fu.choose()">
              <span class="ill"><Icon name="upload" size="s20" /></span>
              <span v-if="progress"><b>{{ progressText }}</b><br><span class="muted md-small">{{ t('forms.media_wait') }}</span></span>
              <span v-else-if="vp.touch"><b>{{ t('forms.media_pick_touch') }}</b><br><span class="muted md-small">{{ t('forms.media_pick_touch_sub') }} {{ limitText }}</span></span>
              <span v-else><b>{{ t('forms.media_drop') }}</b><br><span class="muted md-small">{{ t('forms.media_drop_sub') }} {{ limitText }}</span></span>
            </Button>
            <ProgressBar v-if="progress" :value="progressPercent" :show-value="false" />
          </div>
          <div v-else-if="progress" class="ml-progress" role="status">
            <b>{{ progressText }}</b> <span class="muted md-small">{{ t('forms.media_wait') }}</span>
            <ProgressBar :value="progressPercent" :show-value="false" />
          </div>
          <p v-if="canEdit && vp.phone && !progress && limitText" class="muted md-small ml-limit">{{ limitText }}</p>

          <Toolbar v-if="picked.length && canEdit" class="ml-bulk" role="region" :aria-label="t('forms.media_selected_region')">
            <template #start><b>{{ t('forms.media_selected', { count: picked.length }) }}</b></template>
            <template #end>
              <Select
                v-model="moveTarget" :options="moveOptions" option-label="label" option-value="value" :placeholder="t('forms.media_move_placeholder')"
                :aria-label="t('forms.media_move_label')" append-to="body" @change="(e) => moveChosen(e.value)"
              />
              <Button variant="text" severity="secondary" size="small" :label="t('forms.media_unselect')" @click="picked = []" />
            </template>
          </Toolbar>

          <div v-if="loadError" class="md-pad">
            <Message severity="error" :closable="false">
              <template #icon><Icon name="alert" size="s16" /></template>
              <span>{{ loadError }}</span>
              <Button size="small" severity="secondary" variant="outlined" :label="t('forms.retry')" @click="load()" />
            </Message>
          </div>
          <div v-if="replacing && loading" class="mgrid" role="status" aria-busy="true" :aria-label="t('ui.loading')">
            <Skeleton v-for="n in 8" :key="n" class="mdi-sk" width="100%" height="auto" />
          </div>
          <div v-else-if="!replacing && items.length" class="mgrid">
            <div v-for="m in items" :key="m.id" class="mcell">
              <Button class="mdi" type="button" variant="text" severity="secondary" aria-haspopup="dialog" :aria-pressed="picked.includes(m.id)" :draggable="canEdit" @click="onTile($event, m)" @dragstart="onTileDrag($event, m)">
                <span class="pic">
                  <Tag v-if="m.type === 'pdf'" class="pdf" severity="danger" value="PDF"><template #icon><Icon name="doc" size="s20" /></template></Tag>
                  <img v-else class="mdi-img" :src="m.thumb || thumbUrl(m.src)" :alt="''" loading="lazy" draggable="false">
                </span>
                <span class="nm">{{ m.name }}<small class="num">{{ fileSize(m.kb) }}</small></span>
              </Button>
              <Checkbox
                v-if="canEdit" class="mpick" binary size="large" :model-value="picked.includes(m.id)" :aria-label="t('forms.media_pick_file', { name: m.name })"
                :pt="{ input: { class: 'mpick-in' } }" @update:model-value="togglePick(m.id)"
              />
            </div>
          </div>
          <EmptyState v-else-if="!loadError && (q.trim() || type)" icon="search" :title="t('forms.media_none_title')" :text="t('forms.media_none_text')">
            <Button severity="secondary" variant="outlined" :label="t('forms.media_reset')" @click="reset" />
          </EmptyState>
          <EmptyState v-else-if="!loadError && folder" icon="folder" :title="t('forms.media_folder_empty_title')" :text="canEdit ? t(vp.touch ? 'forms.media_folder_empty_edit_touch' : 'forms.media_folder_empty_edit') : t('forms.media_folder_empty_read')" />
          <EmptyState v-else-if="!loadError" icon="image" :title="t('forms.media_empty_title')" :text="canEdit ? t(vp.touch ? 'forms.media_empty_edit_touch' : 'forms.media_empty_edit') : t('forms.media_empty_read')" />
          <ListPager v-if="total" :page="page" :per-page="perPage" :sizes="[25, 50, 100]" :total="total" :cursors="cursors" :busy="replacing && loading" @update:page="go" @update:per-page="setPerPage" />
        </template>
      </Card>
    </div>

    <Drawer
      v-if="vp.phone" v-model:visible="foldersOpen" v-bind="foldersLayer.bind" position="bottom" class="itk-sheet" :header="t('forms.tree_title')" modal dismissable :close-on-escape="false" :block-scroll="true"
    >
      <FolderTree :model-value="folder" :folders="tree.folders" :total="tree.total" :unfiled="tree.unfiled" :can-edit="canEdit" @update:model-value="chooseFolder" @changed="refresh" @drop-files="moveFiles" />
    </Drawer>
    <MediaDrawer :item="selected" :usage="usage" :usage-error="usageError" :folders="tree.folders" :ratios="tree.ratios" @retry-usage="retryUsage" @close="selected = null" @changed="onChanged" @deleted="onDeleted" />
  </div>
</template>

<style scoped>
.md-small{font-size:var(--t-sm)}
.ml{display:grid;grid-template-columns:minmax(220px,280px) minmax(0,1fr);gap:16px;align-items:start}
.ml-tree{position:sticky;top:20px;max-height:calc(100vh - 40px);overflow:auto}
.ml-main{min-width:0}
.ml-title{font-size:var(--t-md);font-weight:650;margin:0 6px 0 0}
.ml-bar.p-toolbar{background:none;border:0;border-radius:0;padding:12px 14px;gap:10px;flex-wrap:wrap}
.ml-bar :deep(.p-toolbar-start),.ml-bar :deep(.p-toolbar-center),.ml-bar :deep(.p-toolbar-end){gap:10px;align-items:center}
.ml-bar :deep(.p-toolbar-center){flex:1 1 220px;justify-content:flex-start}
.ml-find{flex:1;max-width:360px;min-width:0}
.ml-count{color:var(--ink-2);white-space:nowrap}
.ml-bulk.p-toolbar{border:0;border-bottom:1px solid var(--cy-100);border-radius:0;background:var(--cy-50);padding:8px 14px;gap:10px;flex-wrap:wrap}
.ml-bulk :deep(.p-toolbar-end){gap:10px;flex-wrap:wrap}
.ml-bulk .p-select{min-width:200px}
.ml-progress{margin:12px 14px;display:flex;flex-direction:column;gap:6px}
.ml-limit{margin:8px 14px 0}
.mcell{position:relative;display:flex}
.mcell .mdi{flex:1;min-width:0}
.mdi-img{aspect-ratio:1/1;object-fit:cover}
.mdi-sk{aspect-ratio:1/1}
/* the tick: the Checkbox root is the 18 px box (24 px on a phone); the input is the touch area, centered on the box by prime.css where the finger sizes hold (an own top/left here once moved it 32 px off, P1-1) */
.mpick{position:absolute;top:8px;left:8px;opacity:0;background:#fff;border-radius:4px}
.mcell:hover .mpick,.mpick:focus-within,.mpick:has(:checked),.ml-main:has(.mpick :checked) .mpick{opacity:1}
@media (hover:none){.mpick{opacity:1}}
@media (max-width:767px){
  .ml{grid-template-columns:1fr}
  .mgrid{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;padding:0 12px 14px}
  .mpick{top:8px;left:8px;opacity:1;box-shadow:0 1px 3px rgba(10,24,32,.25)}
  .ml-bar :deep(.p-toolbar-start),.ml-bar :deep(.p-toolbar-center),.ml-bar :deep(.p-toolbar-end){flex:1 1 100%;min-width:0}
  .ml-bar :deep(.p-toolbar-end){justify-content:space-between}
  .ml-bar.p-toolbar{padding:8px 12px}
  .ml-bulk.p-toolbar{position:sticky;top:calc(52px + env(safe-area-inset-top));z-index:20;padding:8px 12px}
  .ml-bulk .p-select{flex:1 1 100%;min-width:0}
  .ml-bulk :deep(.p-toolbar-end){flex:1 1 100%}
}
.ml-folders.p-button{width:100%;max-width:100%;justify-content:flex-start;gap:8px}
.ml-folders .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left;font-weight:600}
.md-pad{padding:14px}
.drop.busy{opacity:.7;cursor:progress}
.drop{flex-direction:column;align-items:stretch;gap:8px;padding:0}
.drop-pick.p-button{justify-content:flex-start;gap:14px;padding:18px;min-height:0;text-align:left;font-weight:inherit;color:inherit;border-radius:var(--r-lg)}
.drop .p-progressbar{margin:0 18px 14px}
.drop-pick.p-button:focus-visible{outline:3px solid var(--cy-100);outline-offset:-3px;border-color:var(--cy)}
.mdi:focus-visible{outline-offset:2px}
</style>
