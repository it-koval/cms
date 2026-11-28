<script setup>
// Dialog to choose a photo from the media library (api.media), with search and upload.
//   <MediaPickerDialog v-model:open="o" @pick="({ src, alt, name }) => ..." />
import { computed, defineAsyncComponent, onBeforeUnmount, ref, watch } from 'vue'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import IconField from 'primevue/iconfield'
import InputIcon from 'primevue/inputicon'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import Skeleton from 'primevue/skeleton'
import Icon from '@/components/ui/Icon.vue'
import { useLayer } from '@/components/ui/overlayStack.js'
import { vp } from '@/utils/viewport.js'
import EmptyState from '@/components/ui/EmptyState.vue'
import ListPager from '@/components/collections/list/ListPager.vue'
import { useListCursor } from '@/composables/useListCursor.js'
import { useToast } from '@/components/ui/useToast.js'
import { api } from '@/api/index.js'
import { thumbUrl } from '@/utils/media.js'
import { t } from '@/i18n/index.js'

const props = defineProps({ open: { type: Boolean, default: false } })
const emit = defineEmits(['update:open', 'pick'])
const toast = useToast()
const items = ref([])
const total = ref(0)
const page = ref(1)
const perPage = ref(25)
const { cursors, position, accept, parameters } = useListCursor()
const q = ref('')
const loading = ref(false)
const loadError = ref('')
const uploading = ref(false)
// FileUpload is loaded when the dialog opens, not with the first screen (SPEC 2.6): the picker is imported by fields that sit in the start chunk
const FileUpload = defineAsyncComponent(() => import('primevue/fileupload'))
const up = ref(null) // the FileUpload of «Загрузить новое фото»

let seq = 0
let timer = null
async function load() {
  const my = ++seq
  loading.value = true
  try {
    const paging = parameters()
    const result = await api.media.list({ q: q.value, type: 'img', page: page.value, perPage: perPage.value, ...paging })
    if (my !== seq) return
    const last = Math.max(1, Math.ceil(result.total / result.perPage))
    if (!result.items.length && (result.page > last || paging.cursor)) return go(Math.min(result.page, last), true)
    accept(result)
    items.value = result.items
    total.value = result.total
    loadError.value = ''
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
  return load()
}
function setPerPage(size) {
  perPage.value = size
  go(1, true)
}
watch(q, () => {
  if (!props.open) return
  ++seq
  position(1, true)
  page.value = 1
  loading.value = true
  clearTimeout(timer)
  timer = setTimeout(() => go(1, true), 150)
}, { flush: 'sync' })
function cancelLoad() { ++seq; clearTimeout(timer) }
watch(() => props.open, (open) => {
  if (!open) return cancelLoad()
  q.value = ''
  items.value = []
  total.value = 0
  loadError.value = ''
  go(1, true)
}, { immediate: true })
onBeforeUnmount(cancelLoad)
// Escape closes this dialog only when it is the topmost layer (SPEC 7.1); Dialog gives the focus back itself. The search is empty at the start, and the touch rule only replaces a FILLED field,
// so on a finger the target is the button «Отмена»: the keyboard does not come up over the dialog.
const layer = useLayer({ close: () => emit('update:open', false), initial: () => (vp.touch || vp.phone ? '[data-initial]' : '#mp-q'), restoreFocus: false })

function pick(m) {
  emit('pick', { src: m.src, alt: m.alt || '', name: m.name })
  emit('update:open', false)
}
// the button of a basic FileUpload listens to Enter only: Space opens the chooser too
const onChooseKey = (e) => { if (e.code === 'Space') up.value?.choose() }
const chooseButton = computed(() => ({ severity: 'secondary', variant: 'outlined', loading: uploading.value, onKeyup: onChooseKey }))
async function onUpload(event) {
  const f = event.files && event.files[0]
  up.value?.clear() // forget the file at once: the same one can be chosen again
  if (!f) return
  uploading.value = true
  try {
    const m = await api.media.upload(f)
    toast.show(t('forms.picker_uploaded'))
    pick(m)
  } catch (err) {
    toast.error(err.message || t('forms.upload_failed'))
  } finally {
    uploading.value = false
  }
}
</script>

<template>
  <Dialog :visible="open" v-bind="layer.bind" :header="t('forms.picker_title')" modal dismissable-mask :close-on-escape="false" class="picker-dlg" :style="{ width: '760px' }" @update:visible="emit('update:open', $event)">
    <div class="mp-bar">
      <IconField class="mp-find">
        <InputIcon><Icon name="search" size="s16" /></InputIcon>
        <InputText id="mp-q" v-model="q" type="search" :placeholder="t('forms.picker_search_placeholder')" :aria-label="t('forms.picker_search')" autocomplete="off" fluid />
      </IconField>
      <FileUpload
        ref="up" mode="basic" auto custom-upload :disabled="uploading" :choose-label="t('forms.picker_upload')" :pt="{ input: { accept: 'image/*', tabindex: -1 } }"
        :choose-button-props="chooseButton" @uploader="onUpload"
      >
        <template #chooseicon><Icon name="upload" size="s16" /></template>
      </FileUpload>
    </div>
    <Skeleton v-if="loading" height="90px" />
    <Message v-else-if="loadError" severity="error" :closable="false">
      <template #icon><Icon name="alert" size="s16" /></template>
      <span>{{ loadError }}</span>
      <Button size="small" severity="secondary" variant="outlined" :label="t('forms.retry')" @click="load" />
    </Message>
    <div v-else-if="items.length" class="mgrid mp-grid">
      <Button v-for="m in items" :key="m.id" class="mdi" type="button" variant="text" severity="secondary" @click="pick(m)">
        <span class="pic"><img class="mdi-img" :src="m.thumb || thumbUrl(m.src)" alt="" loading="lazy"></span>
        <span class="nm">{{ m.name }}<small class="num">{{ t('forms.size_kb', { size: m.kb }) }}</small></span>
      </Button>
    </div>
    <EmptyState v-else icon="image" :title="t('forms.picker_empty_title')" :text="t('forms.picker_empty_text')" />
    <ListPager v-if="total && !loadError" :page="page" :per-page="perPage" :sizes="[25, 50, 100]" :total="total" :cursors="cursors" :busy="loading" @update:page="go" @update:per-page="setPerPage" />
    <template #footer>
      <Button severity="secondary" variant="outlined" data-initial :label="t('forms.cancel')" @click="emit('update:open', false)" />
    </template>
  </Dialog>
</template>

<style scoped>
.mp-bar{display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;padding-bottom:12px}
.mp-find{flex:1 1 220px;min-width:0;max-width:360px}
.mp-grid{padding:0;max-height:min(52vh,460px);overflow:auto}
@media (max-width:767px){
  .mp-bar>*{flex:1 1 100%;max-width:none}
  .mp-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
}
</style>
