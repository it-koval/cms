<script setup>
// Уведомления: which Telegram and MAX chats and which e-mail addresses receive the requests of each form. «Проверить» sends a fake test message to a chat.
// Data lives in the settings object: tgOn / maxOn (boolean), tgRoutes / maxRoutes ({ '*': defaultChatId, '<form name>': chatId }; MAX takes several ids with commas) and mailRoutes ({ '*': 'a@x.com, b@x.com', '<form name>': '…' });
// `mailReady` and `maxReady` (a yes / no from the server) tell whether the site can send mail and whether MAX is connected at all.
import { computed } from 'vue'
import { api } from '@/api/index.js'
import Card from 'primevue/card'
import Column from 'primevue/column'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import ToggleSwitch from 'primevue/toggleswitch'
import Icon from '@/components/ui/Icon.vue'
import AdaptiveTable from '@/components/ui/AdaptiveTable.vue'
import ChatRoutesTable from './ChatRoutesTable.vue'
import { STATUS_PT } from './messagePt.js'
import { FALLBACK_ROUTE, chatIdError, emailsError, maxChatIdsError } from './settingsSchema.js'
import { can } from '@/stores/app.js'
import { same } from '@/utils/objects.js'
import { t } from '@/i18n/index.js'

const props = defineProps({
  data: { type: Object, required: true }, // draft settings
  saved: { type: Object, required: true },
  forms: { type: Array, default: () => [] }, // the site's forms: [{ key, title }]
})
const emit = defineEmits(['set'])

const on = computed(() => props.data.tgOn !== false)
const tgReady = computed(() => props.data.tgReady !== false)
const serverChat = computed(() => !!props.data.tgFallback)
const maxOn = computed(() => props.data.maxOn !== false)
const maxServerChat = computed(() => !!props.data.maxFallback)
const maxReady = computed(() => !!props.data.maxReady) // the MAX client is configured on the server (a token is set)
/* ---- письма о заявках ---- */
const mails = computed(() => props.data.mailRoutes || {})
const savedMails = computed(() => props.saved.mailRoutes || {})
const mailValue = (k) => mails.value[k] || ''
const mailChanged = (k) => (savedMails.value[k] || '') !== mailValue(k)
const mailError = (k) => emailsError(mailValue(k))
function setMail(k, v) {
  const next = { ...mails.value, [k]: v }
  if (!v.trim()) delete next[k] // empty = «как у остальных форм» (for the common row: no letters)
  emit('set', 'mailRoutes', next)
}
const mailRows = computed(() => [{ key: FALLBACK_ROUTE, label: t('settings.notif_other_forms'), hint: t('settings.notif_hint_mail'), main: true }, ...props.forms.map((f) => ({ key: f.key, label: f.title, hint: '', main: false }))])
const mailReady = computed(() => !!props.data.mailReady)
const maxChanged = computed(() => !same(!!props.data.maxOn, !!props.saved.maxOn))
const tgChanged = computed(() => !same(!!props.data.tgOn, !!props.saved.tgOn))
const formsChanged = computed(() => (props.data.forms !== false) !== (props.saved.forms !== false))
const canEdit = computed(() => can('set:notifications', 'edit'))
// ToggleSwitch keeps its own copy of the value: only a real change goes out (a click the parent refuses must not look like a change)
const toggle = (k, current) => (v) => { if (!!v !== !!current) emit('set', k, !!v) }
const mailRowClass = (r) => ({ chg: mailChanged(r.key) })
</script>
<template>
  <Card class="st-card" role="region" aria-labelledby="tn-h">
    <template #title><h2 id="tn-h">{{ t('settings.notif_tg_title') }}</h2></template>
    <template #subtitle>{{ t('settings.notif_tg_desc') }}</template>
    <template #content>
      <Message v-if="!tgReady" class="mn-al" severity="warn" :closable="false" :pt="STATUS_PT">
        <template #icon><Icon name="alert" size="s16" /></template>
        <span>{{ t('settings.notif_tg_not_ready') }} <router-link v-if="can('set:bots')" :to="{ name: 'settings', params: { tab: 'bots' } }">{{ t('settings.notif_bots_setup') }}</router-link><template v-else>{{ t('settings.notif_bots_ask') }}</template></span>
      </Message>

      <div :class="['field', 'tn-on', { 'is-changed': formsChanged }]">
        <div class="lbl">
          <span class="tgl"><ToggleSwitch input-id="tn-forms" :model-value="data.forms !== false" @update:model-value="toggle('forms', data.forms !== false)($event)" /><label for="tn-forms">{{ t('settings.notif_accept') }}</label></span>
          <span class="mark"><span class="pmark" aria-hidden="true"><i /></span>{{ t('settings.changed') }}</span>
        </div>
        <div class="help">{{ t('settings.notif_accept_help') }}</div>
      </div>

      <div :class="['field', 'tn-on', { 'is-changed': tgChanged }]">
        <div class="lbl">
          <span class="tgl"><ToggleSwitch input-id="tn-on" :model-value="on" @update:model-value="toggle('tgOn', on)($event)" /><label for="tn-on">{{ t('settings.notif_tg_on') }}</label></span>
          <span class="mark"><span class="pmark" aria-hidden="true"><i /></span>{{ t('settings.changed') }}</span>
        </div>
        <div class="help">{{ t('settings.notif_tg_on_help') }}</div>
      </div>

      <ChatRoutesTable
        id="tn" :routes="data.tgRoutes || {}" :saved="saved.tgRoutes || {}" :forms="forms" :on="on" :ready="tgReady" :server-chat="serverChat" :readonly="!canEdit" :table-label="t('settings.notif_chats_table')" :chat-label="(form) => t('settings.notif_tg_chat_label', { form })"
        :col-label="t('settings.notif_col_chat')" placeholder="-1001234567890" :validate="chatIdError" :send="api.settings.sendTelegramTest" @set="(next) => emit('set', 'tgRoutes', next)"
      />
      <p class="muted tn-note">{{ t('settings.notif_tg_note') }}</p>
    </template>
  </Card>

  <Card class="st-card" role="region" aria-labelledby="mx-h">
    <template #title><h2 id="mx-h">{{ t('settings.notif_max_title') }}</h2></template>
    <template #subtitle>{{ t('settings.notif_max_desc') }}</template>
    <template #content>
      <Message v-if="!maxReady" class="mn-al" severity="warn" :closable="false" :pt="STATUS_PT">
        <template #icon><Icon name="alert" size="s16" /></template>
        <span>{{ t('settings.notif_max_not_ready') }} <router-link v-if="can('set:bots')" :to="{ name: 'settings', params: { tab: 'bots' } }">{{ t('settings.notif_bots_setup') }}</router-link><template v-else>{{ t('settings.notif_bots_ask') }}</template></span>
      </Message>

      <div :class="['field', 'tn-on', { 'is-changed': maxChanged }]">
        <div class="lbl">
          <span class="tgl"><ToggleSwitch input-id="mx-on" :model-value="maxOn" @update:model-value="toggle('maxOn', maxOn)($event)" /><label for="mx-on">{{ t('settings.notif_max_on') }}</label></span>
          <span class="mark"><span class="pmark" aria-hidden="true"><i /></span>{{ t('settings.changed') }}</span>
        </div>
        <div class="help">{{ t('settings.notif_max_on_help') }}</div>
      </div>

      <ChatRoutesTable
        id="mx" :routes="data.maxRoutes || {}" :saved="saved.maxRoutes || {}" :forms="forms" :on="maxOn" :ready="maxReady" :server-chat="maxServerChat" :readonly="!canEdit" :table-label="t('settings.notif_max_chats_table')" :chat-label="(form) => t('settings.notif_max_chat_label', { form })"
        :col-label="t('settings.notif_max_col_chat')" placeholder="-70000000000001" :validate="maxChatIdsError" :send="api.settings.sendMaxTest" @set="(next) => emit('set', 'maxRoutes', next)"
      />
      <p class="muted tn-note">{{ t('settings.notif_max_note') }}</p>
    </template>
  </Card>

  <Card class="st-card" role="region" aria-labelledby="mn-h">
    <template #title><h2 id="mn-h">{{ t('settings.notif_mail_title') }}</h2></template>
    <template #subtitle>{{ t('settings.notif_mail_desc') }}</template>
    <template #content>
      <Message v-if="!mailReady" class="mn-al" severity="warn" :closable="false" :pt="STATUS_PT">
        <template #icon><Icon name="alert" size="s16" /></template>
        <span>{{ t('settings.notif_mail_not_ready') }} <router-link v-if="can('set:mail')" :to="{ name: 'settings', params: { tab: 'mail' } }">{{ t('settings.notif_mail_setup') }}</router-link><template v-else>{{ t('settings.notif_mail_ask') }}</template></span>
      </Message>
      <AdaptiveTable class="mn-table" :value="mailRows" data-key="key" size="small" :row-class="mailRowClass" :table-props="{ 'aria-label': t('settings.notif_mail_table') }">
        <Column :header="t('settings.notif_col_form')">
          <template #body="{ data: r }">
            <div class="tn-name"><b>{{ r.label }}</b><span v-if="r.hint" class="muted">{{ r.hint }}</span></div>
          </template>
        </Column>
        <Column :header="t('settings.notif_col_mails')">
          <template #body="{ data: r }">
            <div class="tn-in">
              <label class="sr" :for="'mn-' + r.key">{{ t('settings.notif_mail_label', { form: r.label }) }}</label>
              <InputText
                :id="'mn-' + r.key" type="text" inputmode="email" :model-value="mailValue(r.key)" :placeholder="r.main ? 'manager@example.com, boss@example.com' : t('settings.notif_placeholder_like_others')"
                autocomplete="off" spellcheck="false" fluid :invalid="!!mailError(r.key)" :aria-invalid="mailError(r.key) ? 'true' : undefined" @update:model-value="setMail(r.key, $event ?? '')"
              />
              <div v-if="mailError(r.key)" class="err"><Message severity="error" variant="simple" size="small"><template #icon><Icon name="alert" size="s16" /></template>{{ mailError(r.key) }}</Message></div>
            </div>
          </template>
        </Column>
        <template #card="{ data: r }">
          <div :class="['tn-card', mailRowClass(r)]">
            <div class="tn-name"><b>{{ r.label }}</b><span v-if="r.hint" class="muted">{{ r.hint }}</span></div>
            <div class="tn-in">
              <label class="sr" :for="'mn-' + r.key">{{ t('settings.notif_mail_label', { form: r.label }) }}</label>
              <InputText
                :id="'mn-' + r.key" type="text" inputmode="email" :model-value="mailValue(r.key)" :placeholder="r.main ? 'manager@example.com, boss@example.com' : t('settings.notif_placeholder_like_others')"
                autocomplete="off" spellcheck="false" fluid :invalid="!!mailError(r.key)" :aria-invalid="mailError(r.key) ? 'true' : undefined" @update:model-value="setMail(r.key, $event ?? '')"
              />
              <div v-if="mailError(r.key)" class="err"><Message severity="error" variant="simple" size="small"><template #icon><Icon name="alert" size="s16" /></template>{{ mailError(r.key) }}</Message></div>
            </div>
          </div>
        </template>
      </AdaptiveTable>
      <p class="muted tn-note">{{ t('settings.notif_mail_note') }}</p>
    </template>
  </Card>
</template>

<style scoped>
.tn-on{margin-bottom:6px}
.tn-note{font-size:var(--t-sm);margin:10px 0 8px;max-width:64ch}
.mn-al{margin:6px 0 10px}
.tgl{display:inline-flex;align-items:center;gap:8px;font-size:var(--t-sm);color:var(--ink);cursor:pointer}
.tgl label{cursor:pointer}
.tn-name{display:flex;flex-direction:column;gap:2px;padding-top:6px}
.tn-name b{font-weight:600}
.tn-name span{font-size:var(--t-sm)}
.tn-in{display:flex;flex-direction:column;gap:5px;min-width:260px}
.tn-card{display:flex;flex-direction:column;gap:8px}
.tn-card .tn-name{padding-top:0}
.tn-card .tn-in{min-width:0}
.mn-table :deep(.p-datatable-tbody > tr.chg .p-inputtext:not(.p-invalid)),.tn-card.chg :deep(.p-inputtext:not(.p-invalid)){border-color:var(--mag)}
.mn-table :deep(.p-datatable-tbody > tr > td){vertical-align:top}
</style>
