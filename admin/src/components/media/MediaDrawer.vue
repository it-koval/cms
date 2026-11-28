<script setup>
// Details of one media file: preview, size, alt text (photos), folder, focal point and frames (photos), «Где используется», download, delete (with a warning when used).
import { computed, ref, toRef, watch } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { useMediaAlt } from './useMediaAlt.js'
import Button from 'primevue/button'
import Drawer from 'primevue/drawer'
import InputGroup from 'primevue/inputgroup'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import Select from 'primevue/select'
import Tag from 'primevue/tag'
import { RouterLink } from 'vue-router'
import { useLayer } from '@/components/ui/overlayStack.js'
import Icon from '@/components/ui/Icon.vue'
import { PREVIEW, thumbUrl } from '@/utils/media.js'
import { api } from '@/api/index.js'
import { can } from '@/stores/app.js'
import { useToast } from '@/components/ui/useToast.js'
import { useConfirm } from '@/components/ui/useConfirm.js'
import { fileSize } from './fileSize.js'
import ImageEditorDialog from './ImageEditorDialog.vue'
import { t } from '@/i18n/index.js'

const props = defineProps({
  item: { type: Object, default: null },
  usage: { type: Array, default: null }, // null until the scan succeeds
  usageError: { type: Boolean, default: false },
  folders: { type: Array, default: () => [] }, // [{ id, parentId, name }] of the media library
  ratios: { type: Array, default: () => ['16:9', '4:3', '1:1', '3:4'] },
})
const emit = defineEmits(['close', 'changed', 'deleted', 'retry-usage'])
const toast = useToast()
const confirm = useConfirm()

const canEdit = computed(() => can('media', 'edit'))
const canDelete = computed(() => can('media', 'delete'))
const deleting = ref(false)
const open = computed(() => !!props.item)
const isPdf = computed(() => props.item && props.item.type === 'pdf')
const { alt, altDirty, saving, saveAlt } = useMediaAlt(toRef(props, 'item'), canEdit, async (id, value) => {
  try {
    emit('changed', await api.media.update(id, { alt: value }))
    toast.show(t('forms.drawer_alt_saved'))
    return true
  } catch (e) {
    toast.error(e.message || t('forms.drawer_alt_failed'))
    return false
  }
})
const downloadHref = computed(() => (props.item && props.item.src) || '')
const used = computed(() => props.usage || [])
const editor = ref(false)
const folderId = ref('')
const NBSP = String.fromCharCode(160) // an empty Select label keeps the height of a line
const framesText = computed(() => {
  const it = props.item
  if (!it || isPdf.value) return ''
  const parts = Object.keys(it.crops || {})
  if (it.focal) parts.unshift(t('forms.drawer_focal'))
  return parts.length ? parts.join(', ') : t('forms.drawer_frames_none')
})
/** Folders in tree order with the depth shown by dashes. */
const folderOptions = computed(() => {
  const kids = new Map()
  for (const f of props.folders) {
    const k = f.parentId || ''
    if (!kids.has(k)) kids.set(k, [])
    kids.get(k).push(f)
  }
  const out = []
  const walk = (parent, depth) => {
    for (const f of kids.get(parent) || []) {
      out.push({ id: f.id, label: '— '.repeat(depth) + f.name })
      walk(f.id, depth + 1)
    }
  }
  walk('', 0)
  return out
})

// the list of the card: «Без папки» has the value '' (Select of PrimeVue shows no label for '', the #value slot reads our model: SPEC 13.6 П4)
const folderChoices = computed(() => [{ id: '', label: t('forms.no_folder') }, ...folderOptions.value])
const folderShown = computed(() => folderChoices.value.find((o) => o.id === folderId.value)?.label)
watch(() => props.item && props.item.id, () => { editor.value = false })
watch(() => props.item && props.item.folderId, (v) => { folderId.value = v || '' }, { immediate: true })

async function saveFolder() {
  if (!props.item || (props.item.folderId || '') === (folderId.value ?? '')) return
  try {
    emit('changed', await api.media.update(props.item.id, { folderId: folderId.value || null }))
    toast.show(folderId.value ? t('forms.drawer_moved') : t('forms.drawer_unfiled'))
  } catch (e) {
    folderId.value = props.item.folderId || ''
    toast.error(e.message || t('forms.drawer_move_failed'))
  }
}

async function close() {
  if (!props.item) return true
  const id = props.item.id
  if (!await saveAlt() || props.item?.id !== id) return false
  emit('close')
  return true
}
// Escape closes the topmost layer only (SPEC 7.1): the card, or the confirmation / the editor above it. The Drawer never closes itself: the card closes by `close()` after the alt is saved.
const layer = useLayer({ close, scrollLock: true })
// Vue Router awaits the same decision for a usage link and Back. Modified links keep their native behaviour.
onBeforeRouteLeave(close)

async function remove() {
  const m = props.item
  if (!m || deleting.value || props.usage === null || props.usageError) return
  const n = used.value.length
  const places = used.value.slice(0, 3).map((u) => u.label).join('; ') + (n > 3 ? `; ${t('forms.drawer_more_places', { count: n - 3 })}` : '')
  const ok = await confirm({
    title: n ? t('forms.drawer_delete_used_title') : t('forms.drawer_delete_title'),
    message: n
      ? t('forms.drawer_delete_used', { name: m.name, count: n, places })
      : t('forms.drawer_delete_unused', { name: m.name }),
    confirmLabel: n ? t('forms.drawer_delete_anyway') : t('forms.delete'),
    danger: true,
  })
  if (!ok || props.item?.id !== m.id) return
  deleting.value = true
  try {
    await api.media.remove(m.id)
    toast.show(t('forms.drawer_deleted', { name: m.name }))
    emit('deleted', m.id)
  } catch (e) {
    toast.error(e.message || t('forms.drawer_delete_failed'))
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <Drawer
    :visible="open" v-bind="layer.bind" class="md-drawer" position="right" :header="isPdf ? t('forms.drawer_document') : t('forms.photo')" modal dismissable :close-on-escape="false" :block-scroll="true"
    :style="{ width: '460px' }" @update:visible="(v) => !v && close()"
  >
    <template v-if="item">
      <div class="md-pre">
        <Tag v-if="isPdf" class="md-pdf" severity="danger" value="PDF" size="large"><template #icon><Icon name="doc" size="s20" /></template></Tag>
        <img v-else class="md-img" :src="thumbUrl(item.src, PREVIEW)" :alt="item.alt || item.name">
      </div>

      <div>
        <div class="md-name">{{ item.name }}</div>
        <div class="muted num md-meta"><template v-if="!isPdf && item.w">{{ item.w }} × {{ item.h }} · </template>{{ fileSize(item.kb) }}</div>
      </div>

      <div v-if="!isPdf" class="field md-alt">
        <div class="lbl"><label for="md-alt">{{ t('forms.alt_label') }}</label></div>
        <InputGroup>
          <InputText id="md-alt" v-model="alt" maxlength="140" :readonly="!canEdit" :placeholder="canEdit ? t('forms.alt_placeholder') : t('forms.drawer_alt_none')" autocomplete="off" aria-describedby="md-alt-h" @keydown.enter.prevent="saveAlt" />
          <Button v-if="canEdit" variant="outlined" severity="secondary" :disabled="!altDirty || saving" :loading="saving" :label="t('forms.save')" @click="saveAlt">
            <template #icon><Icon name="save" size="s16" /></template>
          </Button>
        </InputGroup>
        <small id="md-alt-h" class="help">{{ t('forms.drawer_alt_hint') }}</small>
      </div>

      <div v-if="folderOptions.length || item.folderId" class="field md-alt">
        <div class="lbl"><label id="md-folder_l" for="md-folder">{{ t('forms.folder') }}</label></div>
        <Select
          v-model="folderId" label-id="md-folder" aria-labelledby="md-folder_l" :options="folderChoices" option-label="label" option-value="id" :disabled="!canEdit" append-to="body" fluid
          @change="saveFolder"
        >
          <template #value="{ placeholder }">{{ folderShown ?? placeholder ?? NBSP }}</template>
        </Select>
      </div>

      <div v-if="!isPdf" class="md-frames">
        <div class="md-h">{{ t('forms.drawer_framing') }}</div>
        <div class="muted md-hint">{{ framesText }}</div>
        <Button v-if="canEdit" class="md-edit" size="small" severity="secondary" variant="outlined" :label="t('forms.drawer_frame_and_focal')" @click="editor = true">
          <template #icon><Icon name="crop" size="s14" /></template>
        </Button>
      </div>

      <div class="md-used">
        <div class="md-h">{{ t('forms.drawer_used') }}</div>
        <Message v-if="usageError" severity="error" :closable="false">
          <template #icon><Icon name="alert" size="s16" /></template>
          <span>{{ t('forms.drawer_usage_failed') }}</span>
          <Button size="small" severity="secondary" variant="outlined" :label="t('forms.retry')" @click="emit('retry-usage')" />
        </Message>
        <div v-else-if="usage === null" class="muted md-hint" role="status">{{ t('forms.drawer_checking') }}</div>
        <template v-else-if="used.length">
          <Button v-for="u in used" :key="u.label" :as="RouterLink" :to="u.to" variant="link" size="small" :label="u.label">
            <template #icon><Icon name="link" size="s14" /></template>
          </Button>
        </template>
        <span v-else class="muted md-hint">{{ t('forms.drawer_unused') }}</span>
      </div>
      <Message v-if="used.length" severity="warn" :closable="false">
        <template #icon><Icon name="alert" size="s16" /></template>
        <span>{{ t('forms.drawer_used_warning') }}</span>
      </Message>
    </template>
    <template #footer>
      <Button v-if="canDelete" class="md-del" severity="danger" variant="outlined" :disabled="deleting || !item || usage === null || usageError" :loading="deleting" :label="t('forms.delete')" @click="remove">
        <template #icon><Icon name="trash" size="s14" /></template>
      </Button>
      <Button v-if="downloadHref" as="a" :href="downloadHref" :download="item && item.name" severity="secondary" variant="outlined" :label="t('forms.drawer_download')">
        <template #icon><Icon name="download" size="s14" /></template>
      </Button>
      <Button severity="secondary" variant="outlined" :label="t('forms.close')" @click="close" />
    </template>
  </Drawer>
  <ImageEditorDialog v-model:open="editor" :item="item" :ratios="ratios" @saved="emit('changed', $event)" />
</template>

<style scoped>
/* the layout of the Drawer content and footer is in styles/prime.css (block Э6): the Drawer is teleported to body, a scoped rule cannot reach it */
.md-pre{border-radius:var(--r);overflow:hidden;background:var(--hair-2);aspect-ratio:4/3;display:grid;place-items:center;border:1px solid var(--hair);flex:none}
.md-img{width:100%;height:100%;object-fit:contain;display:block}
.md-pdf.p-tag{background:none;flex-direction:column;align-items:center;gap:6px;font-weight:650}
.md-name{font-weight:620;overflow-wrap:anywhere;word-break:normal}
.md-meta{font-size:var(--t-sm)}
.md-alt{margin:0 -12px}
@media (max-width:767px){.md-alt{margin:0}}
.md-used{display:flex;flex-direction:column;gap:6px;align-items:flex-start}
.md-h{font-weight:620}
.md-hint{font-size:var(--t-sm)}
.md-del{margin-right:auto}
.md-frames{display:flex;flex-direction:column;gap:6px;align-items:flex-start}
.md-edit{margin-top:2px}
</style>
