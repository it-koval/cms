<script setup>
// «Предпросмотр»: the draft as visitors would see it, full screen, without the editing overlay (the same server render as the editor canvas, PreviewFrame `clean`).
// A Dialog of PrimeVue over the whole window (class fp-dialog, prime.css): the mask, the scroll lock and the focus trap are the Dialog's; Escape goes through the layer coordinator
// (SPEC 7.1), the focus goes to «Закрыть» and returns to the button that opened the preview.
import { computed, onBeforeUnmount, ref } from 'vue'
import Dialog from 'primevue/dialog'
import Button from 'primevue/button'
import SelectButton from 'primevue/selectbutton'
import Icon from '@/components/ui/Icon.vue'
import PreviewFrame from './PreviewFrame.vue'
import { useLayer } from '@/components/ui/overlayStack.js'
import { t } from '@/i18n/index.js'
import { isMulti, langName } from '@/utils/locales.js'
import { vp } from '@/utils/viewport.js'

const props = defineProps({ page: { type: Object, required: true } })
const multi = computed(() => isMulti())
const emit = defineEmits(['close'])
const dev = ref('desktop')
const vis = computed(() => props.page.sections.filter((s) => !s.hidden))
const DEVICES = computed(() => [
  { value: 'desktop', label: t('editor.device_desktop'), icon: 'monitor' },
  { value: 'phone', label: t('editor.device_phone'), icon: 'phone2' },
])
const pickDevice = (v) => { if (v && v !== dev.value) dev.value = v }

const layer = useLayer({ close: () => emit('close'), initial: '[data-initial]', restoreFocus: false })
// The parent closes the preview with v-if: the Dialog is unmounted without its leave hooks, so neither PrimeVue nor the coordinator returns the focus. It goes back here.
const opener = typeof document !== 'undefined' ? document.activeElement : null
onBeforeUnmount(() => {
  if (opener && opener !== document.body && opener.isConnected && typeof opener.focus === 'function') opener.focus({ preventScroll: true })
})
</script>

<template>
  <Dialog
    :visible="true" modal :closable="false" :draggable="false" :close-on-escape="false" v-bind="layer.bind" class="fp-dialog"
    :pt="{ root: { 'aria-label': t('editor.preview_dialog') }, content: { class: 'fp-content' } }" @update:visible="(v) => !v && emit('close')"
  >
    <template #header>
      <div class="fp-bar">
        <b>{{ t('editor.preview_heading', { title: page.title }) }}</b>
        <template v-if="!vp.phone">
          <span v-if="multi && page.locale" class="muted">{{ langName(page.locale) }}</span>
          <span class="muted">{{ t('editor.preview_draft_sections', { count: vis.length }) }}</span>
          <SelectButton class="fp-dev" :model-value="dev" :options="DEVICES" option-value="value" option-label="label" :allow-empty="false" size="small" :pt="{ root: { 'aria-label': t('editor.screen_width') } }" @update:model-value="pickDevice">
            <template #option="{ option }"><Icon :name="option.icon" size="s16" /><span class="sr">{{ option.label }}</span></template>
          </SelectButton>
        </template>
        <Button type="button" severity="secondary" variant="outlined" class="fp-close" data-initial :label="t('editor.close')" @click="emit('close')"><template #icon><Icon name="x" size="s16" /></template></Button>
      </div>
    </template>
    <div class="fp-st"><PreviewFrame :page-id="page.id" :locale="page.locale" clean :phone="dev === 'phone'" /></div>
  </Dialog>
</template>

<style scoped>
.fp-dev { margin-left: auto; }
.fp-st { height: 100%; padding: 24px; display: flex; justify-content: center; background: #C9D1D6; }
.fp-st :deep(.pv-wrap) { width: 100%; max-width: 1280px; }
.fp-st :deep(.pv-wrap:has(.pv-iframe.phone)) { max-width: 390px; }
@media (max-width: 767px) { .fp-st { padding: 0; } }
</style>
