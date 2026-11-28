<script setup>
// The table «form → chat» of one messenger (Telegram, MAX): a row per form plus «Остальные формы» (FALLBACK_ROUTE), a «Проверить» button per row.
// The screen owns the data: `routes` ({ '*': ids, '<form key>': ids }) comes in, the whole next object goes out with 'set'.
import { computed, reactive } from 'vue'
import Button from 'primevue/button'
import Column from 'primevue/column'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import Icon from '@/components/ui/Icon.vue'
import AdaptiveTable from '@/components/ui/AdaptiveTable.vue'
import { STATUS_PT } from './messagePt.js'
import { useToast } from '@/components/ui/useToast.js'
import { FALLBACK_ROUTE, needsFallbackChat } from './settingsSchema.js'
import { t } from '@/i18n/index.js'

const props = defineProps({
  id: { type: String, required: true }, // prefix of the field ids, one per messenger
  routes: { type: Object, default: () => ({}) },
  saved: { type: Object, default: () => ({}) },
  forms: { type: Array, default: () => [] }, // [{ key, title }]
  on: { type: Boolean, default: true },
  serverChat: { type: Boolean, default: false }, // the server has chats of its own (config), so «Остальные формы» may stay empty
  ready: { type: Boolean, default: true }, // the messenger is connected on the server; without it the test is not possible
  tableLabel: { type: String, required: true },
  chatLabel: { type: Function, required: true }, // (form title) => the accessible name of the field of that row
  colLabel: { type: String, required: true },
  placeholder: { type: String, required: true }, // an example id for the «Остальные формы» row
  validate: { type: Function, required: true }, // (value) => '' | error text
  send: { type: Function, required: true }, // ({ form, chatId }) => Promise: a test message
  readonly: { type: Boolean, default: false }, // a role without «Править»: no «Проверить» buttons
})
const emit = defineEmits(['set'])
const toast = useToast()
const testing = reactive({})

const rows = computed(() => [{ key: FALLBACK_ROUTE, label: t('settings.notif_other_forms'), hint: props.serverChat ? t('settings.notif_hint_chat_server') : t('settings.notif_hint_chat'), main: true }, ...props.forms.map((f) => ({ key: f.key, label: f.title, hint: '', main: false }))])
const valueOf = (k) => props.routes[k] || ''
const effective = (k) => valueOf(k) || (k === FALLBACK_ROUTE ? '' : valueOf(FALLBACK_ROUTE))
const errorOf = (r) => {
  if (!props.on) return changed(r.key) ? props.validate(valueOf(r.key)) : ''
  return props.validate(valueOf(r.key))
}
// the chat for the other forms may stay empty: the requests of forms without a chat then reach no messenger, so the row warns but saving is not blocked
const warningOf = (r) => (r.main && props.on && props.ready && !errorOf(r) && needsFallbackChat(props.routes, props.forms, props.serverChat) ? t('settings.notif_chat_missing') : '')
const changed = (k) => (props.saved[k] || '') !== valueOf(k)
const rowClass = (r) => ({ chg: changed(r.key), off: !props.on })
const fieldPlaceholder = (r) => (r.main ? (props.serverChat ? t('settings.notif_placeholder_server') : props.placeholder) : t('settings.notif_placeholder_like_others'))
const canTest = (r) => props.on && props.ready && !!effective(r.key) && !props.validate(effective(r.key))

function setRoute(k, v) {
  const next = { ...props.routes, [k]: v }
  if (!v && k !== FALLBACK_ROUTE) delete next[k] // an empty override means «как у остальных форм»
  emit('set', next)
}
async function test(r) {
  if (testing[r.key]) return
  testing[r.key] = true
  const chat = effective(r.key)
  try {
    await props.send({ form: r.key, chatId: chat })
    toast.show(t('settings.notif_test_sent', { chat }))
  } catch (e) {
    toast.error(e.message || t('settings.notif_test_failed'))
  } finally {
    testing[r.key] = false
  }
}
</script>
<template>
  <AdaptiveTable class="tn-table" :value="rows" data-key="key" size="small" :row-class="rowClass" :table-props="{ 'aria-label': tableLabel }">
    <Column :header="t('settings.notif_col_form')">
      <template #body="{ data: r }">
        <div class="tn-name"><b>{{ r.label }}</b><span v-if="r.hint" class="muted">{{ r.hint }}</span></div>
      </template>
    </Column>
    <Column :header="colLabel">
      <template #body="{ data: r }">
        <div class="tn-in">
          <label class="sr" :for="id + '-' + r.key">{{ chatLabel(r.label) }}</label>
          <InputText
            :id="id + '-' + r.key" type="text" :model-value="valueOf(r.key)" :disabled="!on" :placeholder="fieldPlaceholder(r)" autocomplete="off" fluid
            :invalid="!!errorOf(r)" :aria-invalid="errorOf(r) ? 'true' : undefined" :aria-describedby="errorOf(r) ? id + '-error-' + r.key : undefined" @update:model-value="setRoute(r.key, String($event ?? '').trim())"
          />
          <div v-if="errorOf(r)" :id="id + '-error-' + r.key" class="err"><Message severity="error" variant="simple" size="small"><template #icon><Icon name="alert" size="s16" /></template>{{ errorOf(r) }}</Message></div>
          <div v-else-if="warningOf(r)" class="tn-warn"><Message severity="warn" variant="simple" size="small" :pt="STATUS_PT"><template #icon><Icon name="warn" size="s16" /></template>{{ warningOf(r) }}</Message></div>
        </div>
      </template>
    </Column>
    <Column v-if="!readonly">
      <template #header><span class="sr">{{ t('settings.notif_col_test') }}</span></template>
      <template #body="{ data: r }">
        <Button type="button" size="small" variant="outlined" severity="secondary" :loading="!!testing[r.key]" :disabled="!canTest(r)" :label="t('settings.notif_test')" @click="test(r)">
          <template #icon="slot"><Icon :class="slot.class" name="send" size="s14" /></template>
        </Button>
      </template>
    </Column>
    <template #card="{ data: r }">
      <div :class="['tn-card', rowClass(r)]">
        <div class="tn-name"><b>{{ r.label }}</b><span v-if="r.hint" class="muted">{{ r.hint }}</span></div>
        <div class="tn-in">
          <label class="sr" :for="id + '-' + r.key">{{ chatLabel(r.label) }}</label>
          <InputText
            :id="id + '-' + r.key" type="text" :model-value="valueOf(r.key)" :disabled="!on" :placeholder="fieldPlaceholder(r)" autocomplete="off" fluid
            :invalid="!!errorOf(r)" :aria-invalid="errorOf(r) ? 'true' : undefined" :aria-describedby="errorOf(r) ? id + '-error-' + r.key : undefined" @update:model-value="setRoute(r.key, String($event ?? '').trim())"
          />
          <div v-if="errorOf(r)" :id="id + '-error-' + r.key" class="err"><Message severity="error" variant="simple" size="small"><template #icon><Icon name="alert" size="s16" /></template>{{ errorOf(r) }}</Message></div>
          <div v-else-if="warningOf(r)" class="tn-warn"><Message severity="warn" variant="simple" size="small" :pt="STATUS_PT"><template #icon><Icon name="warn" size="s16" /></template>{{ warningOf(r) }}</Message></div>
        </div>
        <Button v-if="!readonly" type="button" size="small" variant="outlined" severity="secondary" :loading="!!testing[r.key]" :disabled="!canTest(r)" :label="t('settings.notif_test')" @click="test(r)">
          <template #icon="slot"><Icon :class="slot.class" name="send" size="s14" /></template>
        </Button>
      </div>
    </template>
  </AdaptiveTable>
</template>

<style scoped>
.tn-name{display:flex;flex-direction:column;gap:2px;padding-top:6px}
.tn-name b{font-weight:600}
.tn-name span{font-size:var(--t-sm)}
.tn-in{display:flex;flex-direction:column;gap:5px;min-width:260px}
.tn-card{display:flex;flex-direction:column;gap:8px;align-items:flex-start}
.tn-card .tn-name{padding-top:0}
.tn-card .tn-in{width:100%;min-width:0}
:deep(.p-datatable-tbody > tr.chg .p-inputtext:not(.p-invalid)){border-color:var(--mag)}
.tn-card.chg :deep(.p-inputtext:not(.p-invalid)){border-color:var(--mag)}
:deep(.p-datatable-tbody > tr > td){vertical-align:top}
</style>
