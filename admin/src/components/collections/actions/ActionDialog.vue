<script setup>
// The modal of an action that asks for something first (Action::modal('Заголовок', ...fields)): the fields are drawn by the same form engine as everywhere (SchemaForm),
// the buttons are «Отмена» and the action's own name. A component given by a plugin ({ modal: Component }) is drawn instead of the fields and brings its own buttons.
// A Dialog of PrimeVue registered in the layer stack (SPEC 2.3, 7.1): one Escape closes it, never while the action runs.
//   <ActionDialog :actions="useActions(...)" />
import { computed } from 'vue'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import Message from 'primevue/message'
import { useLayer } from '@/components/ui/overlayStack.js'
import SchemaForm from '@/components/form/SchemaForm.vue'
import { t } from '@/i18n/index.js'

const props = defineProps({ actions: { type: Object, required: true } })
const d = computed(() => props.actions.dialog)
const fields = computed(() => (d.value.action && d.value.action.modal && d.value.action.modal.fields) || [])
const title = computed(() => (d.value.action && d.value.action.modal && d.value.action.modal.title) || (d.value.action ? d.value.action.label : ''))
const forText = computed(() => {
  const n = d.value.ids.length
  return n ? t('collections.ad_selected', { count: n }) : ''
})
const formId = 'ad-form'
const setOpen = (v) => { if (!v && !d.value.busy) props.actions.close() }
const layer = useLayer({ close: () => { if (!d.value.busy) props.actions.close() }, restoreFocus: false, scrollLock: true })
</script>

<template>
  <Dialog
    :visible="d.open" v-bind="layer.bind" modal :header="title" class="ad-dialog" :style="{ width: '520px' }" :close-on-escape="false" :closable="!d.busy" :dismissable-mask="!d.busy"
    @update:visible="setOpen"
  >
    <component :is="d.component" v-if="d.component" :resource="actions.resource()" :action="d.action" :ids="d.ids" :close="actions.close" :run="actions.runFromDialog" />
    <form v-else :id="formId" class="ad" novalidate @submit.prevent="actions.submit()">
      <p v-if="forText" class="muted ad-for">{{ forText }}</p>
      <Message v-if="d.action && d.action.confirm" class="ad-conf" severity="warn" variant="simple" size="small" :closable="false">{{ d.action.confirm }}</Message>
      <SchemaForm plain-required :schema="fields" :model-value="d.input" :quiet="d.quiet" id-prefix="act" @update:model-value="d.input = $event" />
      <Message v-if="d.error" class="ad-err" severity="error" :closable="false">{{ d.error }}</Message>
    </form>
    <template v-if="!d.component" #footer>
      <Button variant="outlined" severity="secondary" :disabled="d.busy" :label="t('collections.ad_cancel')" @click="actions.close()" />
      <Button type="submit" :form="formId" :severity="d.action && d.action.danger ? 'danger' : undefined" :loading="d.busy" :label="d.action ? d.action.label : t('collections.ad_run')" />
    </template>
  </Dialog>
</template>

<style scoped>
.ad { display: flex; flex-direction: column; gap: 6px; }
.ad-for { font-size: var(--t-sm); }
.ad-err { margin-top: 4px; }
.ad :deep(.field) { margin: 0 -12px; }
</style>
