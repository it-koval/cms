<script setup>
// «Мои токены для ИИ-ассистентов» in «Мой профиль»: the keys of the person at the screen (name, what the key may do, how long it lives), the key shown ONCE after it is made
// (with «Скопировать» and the line to connect Claude Code), the list with the last use, «Отозвать». The server decides what is allowed: a key never has more rights than the person.
// While an administrator keeps MCP switched off, the server answers 403 and the section says so instead of the list.
// «Заявки» cannot share a key with «Менять черновики» / «Публиковать» (the server says `excludes` for each scope and refuses such a key with 422): the incompatible boxes are switched off and say why.
import { computed, nextTick, onMounted, reactive, ref } from 'vue'
import { api } from '@/api/index.js'
import Button from 'primevue/button'
import Checkbox from 'primevue/checkbox'
import Fieldset from 'primevue/fieldset'
import InputGroup from 'primevue/inputgroup'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import Select from 'primevue/select'
import Tag from 'primevue/tag'
import Icon from '@/components/ui/Icon.vue'
import { STATUS_PT } from '@/components/settings/messagePt.js'
import { copyText, useClipboard } from '@/components/settings/useClipboard.js'
import { fieldPt } from '@/components/form/fieldProps.js'
import { useToast } from '@/components/ui/useToast.js'
import { useConfirm } from '@/components/ui/useConfirm.js'
import { fmtD, fmtDT } from '@/utils/format.js'
import { t } from '@/i18n/index.js'

const toast = useToast()
const confirm = useConfirm()
const phase = ref('load') // load | off | ready | error
const message = ref('')
const info = ref({ endpoint: '', scopes: [], expires: [], tokens: [] })
const form = reactive({ open: false, name: '', scopes: ['read'], expires: 90, submitted: false, error: '', server: {} })
const made = ref(null) // { plain, name }: shown once
const onceNote = t('core.mt_made_once').split('{b}') // the bold part stands between two {b}
const busy = ref('')

async function load() {
  try {
    info.value = await api.mcp.mine()
    phase.value = 'ready'
  } catch (e) {
    message.value = e.message || t('core.mt_load_failed')
    phase.value = e.status === 403 ? 'off' : 'error'
  }
}
onMounted(load)

const scopes = computed(() => info.value.scopes)
const scopeLabel = computed(() => Object.fromEntries(scopes.value.map((s) => [s.key, s.label])))
const termLabel = (d) => (d === null ? t('core.mt_term_none') : d === 30 ? t('core.mt_term_30') : d === 90 ? t('core.mt_term_90') : d === 365 ? t('core.mt_term_year') : t('core.mt_term_days', { days: d }))
const stateText = { active: t('core.mt_state_active'), expired: t('core.mt_state_expired'), revoked: t('core.mt_state_revoked') }
const stateSeverity = { active: 'success', expired: 'warn', revoked: 'danger' }
const errors = computed(() => ({
  name: form.name.trim() ? '' : t('core.mt_name_required'),
  scopes: form.scopes.length ? '' : t('core.mt_scope_required'),
}))
const shown = (k) => (form.submitted ? errors.value[k] || form.server[k] || '' : '')

// the labels of the chosen scopes that forbid this one (none: it can be chosen)
const blockedBy = (key) => {
  const s = scopes.value.find((x) => x.key === key)
  return form.scopes.filter((k) => ((s && s.excludes) || []).includes(k)).map((k) => scopeLabel.value[k] || k)
}
const scopeHint = (s) => {
  if (!s.available) return t('core.mt_no_rights')
  const by = blockedBy(s.key)
  return by.length ? t('core.mt_excluded', { names: by.map((name) => t('core.quoted', { text: name })).join(', ') }) : s.hint
}
const hasExclusions = computed(() => scopes.value.some((s) => s.excludes && s.excludes.length))

// the term: Select of PrimeVue takes `null` for «nothing chosen», but «no term» is a real value, so the options carry a key of their own ('none' for null)
const termKey = (d) => (d === null ? 'none' : String(d))
const termOptions = computed(() => info.value.expires.map((d) => ({ key: termKey(d), value: d, label: termLabel(d) })))
const pickTerm = (key) => {
  const option = termOptions.value.find((o) => o.key === key)
  if (option && option.value !== form.expires) form.expires = option.value // Select announces the same option again as a change
}
// a box of a right: the dependent rights come and go with it (toggle); a click that changes nothing is not a change
const onScope = (key) => (on) => { if (!!on !== form.scopes.includes(key)) toggle(key, !!on) }

function openForm() {
  Object.assign(form, { open: true, name: '', scopes: ['read'], expires: 90, submitted: false, error: '', server: {} })
  made.value = null
  // the form appears under the button, maybe below the edge of the window: bring it into view and put the focus in the name (P2-6)
  nextTick(() => {
    const name = document.getElementById('mt-name')
    if (!name) return
    name.closest('form')?.scrollIntoView({ block: 'nearest' })
    name.focus({ preventScroll: true })
  })
}
function toggle(key, on) {
  const set = new Set(form.scopes)
  if (on) {
    set.add(key)
    if (key === 'publish') set.add('write')
    if (key === 'write' || key === 'publish') set.add('read')
  } else {
    set.delete(key)
    if (key === 'read') { set.delete('write'); set.delete('publish') }
    if (key === 'write') set.delete('publish')
  }
  form.scopes = [...set]
}

async function create() {
  form.submitted = true
  form.error = ''
  form.server = {}
  if (errors.value.name || errors.value.scopes) return
  busy.value = 'create'
  try {
    const r = await api.mcp.create({ name: form.name.trim(), scopes: form.scopes, expires: form.expires })
    made.value = { plain: r.plain, name: r.token.name }
    form.open = false
    // the new key goes to the clipboard at once (it is shown only now); if the browser refuses, the key is still on the screen with its «Скопировать»
    copyText(r.plain).then((ok) => { if (ok) toast.show(t('core.tf_key_copied')) })
    info.value = await api.mcp.mine()
  } catch (e) {
    const d = (e.details && typeof e.details === 'object') ? e.details : {}
    form.server = { name: d.name || '', scopes: d.scopes || '', expires: d.expires || '' }
    if (!form.server.name && !form.server.scopes && !form.server.expires) form.error = e.message || t('core.mt_create_failed')
  } finally {
    busy.value = ''
  }
}

async function revoke(token) {
  if (!(await confirm({
    title: t('core.mt_revoke_title', { name: token.name }),
    message: t('core.mt_revoke_message'),
    confirmLabel: t('core.mt_revoke'), cancelLabel: t('core.mt_keep'), danger: true,
  }))) return
  busy.value = token.id
  try {
    await api.mcp.revokeMine(token.id)
    info.value = await api.mcp.mine()
    toast.show(t('core.mt_revoked'))
  } catch (e) {
    toast.error(e.message || t('core.mt_revoke_failed'))
  } finally {
    busy.value = ''
  }
}

const clipboard = useClipboard()
const copy = (text, done) => clipboard.copy(text, done, t('core.tf_copy_failed'))
const command = computed(() => (made.value ? `claude mcp add --transport http mysite ${info.value.endpoint} --header "Authorization: Bearer ${made.value.plain}"` : ''))
</script>
<template>
  <section class="mt" aria-labelledby="mt-h">
    <div class="mt-head">
      <div class="mt-t">
        <b id="mt-h">{{ t('core.mt_title') }}</b>
        <span>{{ t('core.mt_intro') }}</span>
      </div>
      <Button v-if="phase === 'ready' && !form.open" type="button" size="small" variant="outlined" severity="secondary" :label="t('core.mt_create')" @click="openForm" />
    </div>

    <div v-if="phase === 'load'" class="muted mt-note">{{ t('core.tf_loading') }}</div>
    <Message v-else-if="phase === 'off'" severity="info" :closable="false" :pt="STATUS_PT">
      <template #icon><Icon name="info" size="s16" /></template>
      {{ message }}
    </Message>
    <Message v-else-if="phase === 'error'" severity="error" :closable="false">
      <template #icon><Icon name="alert" size="s16" /></template>
      <span class="mt-err-t">{{ message }}</span>
      <Button type="button" size="small" variant="outlined" severity="secondary" :label="t('core.retry')" @click="load" />
    </Message>

    <template v-else>
      <!-- the key, once -->
      <div v-if="made" class="mt-made" role="status">
        <Message severity="info" :closable="false" :pt="{ root: { role: 'presentation', 'aria-live': 'off' } }">
          <template #icon><Icon name="info" size="s16" /></template>
          {{ t('core.mt_made_head', { name: made.name }) }} {{ onceNote[0] }}<b>{{ onceNote[1] }}</b>{{ onceNote[2] }}
        </Message>
        <div class="mt-box">
          <label class="sr" for="mt-plain">{{ t('core.mt_key') }}</label>
          <InputGroup>
            <InputText id="mt-plain" class="mt-plain" type="text" readonly :model-value="made.plain" autocomplete="off" spellcheck="false" @focus="$event.target.select()" />
            <Button type="button" :label="t('core.tf_copy')" @click="copy(made.plain, t('core.tf_key_copied'))">
              <template #icon="slot"><Icon :class="slot.class" name="copy" size="s14" /></template>
            </Button>
          </InputGroup>
        </div>
        <p class="muted mt-note">{{ t('core.mt_for_claude') }}</p>
        <pre class="mt-code" tabindex="0"><code>{{ command }}</code></pre>
        <div class="mt-btns">
          <Button type="button" size="small" variant="outlined" severity="secondary" :label="t('core.mt_copy_command')" @click="copy(command, t('core.mt_command_copied'))">
            <template #icon="slot"><Icon :class="slot.class" name="copy" size="s14" /></template>
          </Button>
          <Button type="button" size="small" variant="outlined" severity="secondary" :label="t('core.mt_saved_key')" @click="made = null" />
        </div>
      </div>

      <!-- new key -->
      <form v-if="form.open" class="mt-form" novalidate @submit.prevent="create">
        <div :class="['field', { 'is-error': !!shown('name') }]">
          <div class="lbl"><label for="mt-name">{{ t('core.mt_name') }}</label></div>
          <InputText id="mt-name" v-model="form.name" type="text" maxlength="120" autocomplete="off" fluid :placeholder="t('core.mt_name_example')" :invalid="!!shown('name')" :aria-invalid="shown('name') ? 'true' : undefined" :aria-describedby="shown('name') ? 'mt-name_e' : undefined" />
          <div v-if="shown('name')" id="mt-name_e" class="err"><Message severity="error" variant="simple" size="small"><template #icon><Icon name="alert" size="s16" /></template>{{ shown('name') }}</Message></div>
        </div>
        <Fieldset :legend="t('core.mt_scopes')" :class="['mt-scopes', { 'is-error': !!shown('scopes') }]">
          <div v-for="s in scopes" :key="s.key" :class="['mt-sc', { off: !s.available || blockedBy(s.key).length }]">
            <Checkbox binary :input-id="`mt-sc-${s.key}`" :model-value="form.scopes.includes(s.key)" :disabled="!s.available || blockedBy(s.key).length > 0" @update:model-value="onScope(s.key)($event)" />
            <label :for="`mt-sc-${s.key}`"><b>{{ s.label }}</b><small>{{ scopeHint(s) }}</small></label>
          </div>
          <p v-if="hasExclusions" class="muted mt-note">{{ t('core.mt_exclusions') }}</p>
          <Message v-if="form.scopes.includes('requests')" class="mt-warn" severity="warn" :closable="false" :pt="STATUS_PT">
            <template #icon><Icon name="alert" size="s16" /></template>
            {{ (scopes.find((s) => s.key === 'requests') || {}).warning }}
          </Message>
          <div v-if="shown('scopes')" class="err"><Message severity="error" variant="simple" size="small"><template #icon><Icon name="alert" size="s16" /></template>{{ shown('scopes') }}</Message></div>
        </Fieldset>
        <div class="field">
          <div class="lbl"><label id="mt-exp_l" for="mt-exp">{{ t('core.mt_term') }}</label></div>
          <Select
            label-id="mt-exp" aria-labelledby="mt-exp_l" :model-value="termKey(form.expires)" :options="termOptions" option-label="label" option-value="key" append-to="body" fluid
            :pt="fieldPt('select', 'mt-exp', true, '')" @update:model-value="pickTerm"
          />
          <div id="mt-exp_h" class="help">{{ t('core.mt_term_help') }}</div>
        </div>
        <Message v-if="form.error" severity="error" :closable="false">
          <template #icon><Icon name="alert" size="s16" /></template>
          {{ form.error }}
        </Message>
        <div class="mt-btns">
          <Button type="submit" size="small" :loading="busy === 'create'" :label="t('core.mt_create')" />
          <Button type="button" size="small" variant="outlined" severity="secondary" :label="t('core.tf_cancel')" @click="form.open = false" />
        </div>
      </form>

      <!-- the list -->
      <ul v-if="info.tokens.length" class="mt-list" :aria-label="t('core.mt_list')">
        <li v-for="tok in info.tokens" :key="tok.id">
          <div class="mt-i">
            <b>{{ tok.name }}</b> <span class="muted num">…{{ tok.hint }}</span> <Tag :severity="stateSeverity[tok.state]" :value="stateText[tok.state]" />
            <span class="muted">{{ tok.scopes.map((s) => scopeLabel[s] || s).join(', ') }} · {{ tok.lastUsedAt ? t('core.mt_last_used', { when: fmtDT(tok.lastUsedAt) }) : t('core.mt_never_used') }} · {{ tok.expiresAt ? t('core.mt_until', { date: fmtD(tok.expiresAt) }) : t('core.mt_no_term') }}</span>
          </div>
          <Button v-if="tok.state === 'active'" type="button" size="small" variant="outlined" severity="secondary" :loading="busy === tok.id" :label="t('core.mt_revoke')" @click="revoke(tok)" />
        </li>
      </ul>
      <p v-else-if="!form.open && !made" class="muted mt-note">{{ t('core.mt_none') }}</p>
    </template>
  </section>
</template>

<style scoped>
.mt{display:flex;flex-direction:column;gap:12px}
.mt-head{display:flex;align-items:center;gap:14px}
.mt-t{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.mt-t b{font-weight:600;font-size:var(--t-sm)}
.mt-t span,.mt-note{font-size:var(--t-sm);color:var(--ink-2);line-height:1.4;margin:0}
.mt-err-t{margin-right:12px}
.mt-made{display:flex;flex-direction:column;gap:10px}
.mt-box :deep(.mt-plain){flex:1;min-width:0;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:var(--t-sm)}
.mt-code{margin:0;padding:10px 12px;background:var(--hair-2);border-radius:var(--r);overflow:auto;font:var(--t-xs)/1.5 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;white-space:pre-wrap;word-break:break-all}
.mt-btns{display:flex;flex-wrap:wrap;gap:8px}
.mt-form{display:flex;flex-direction:column;gap:6px}
.mt-form .field{margin:0 -12px}
.mt-scopes :deep(.p-fieldset-legend){font-size:var(--t-sm);font-weight:600}
.mt-scopes :deep(.p-fieldset-content){display:flex;flex-direction:column;gap:8px}
.mt-sc{display:flex;align-items:flex-start;gap:9px}
.mt-sc.off{opacity:.55}
.mt-sc label{display:flex;flex-direction:column;gap:1px;cursor:pointer}
.mt-sc.off label{cursor:default}
.mt-sc small{font-size:var(--t-xs);color:var(--ink-2);line-height:1.35}
.mt-warn{margin:2px 0 0}
.mt-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column}
.mt-list li{display:flex;align-items:center;gap:12px;padding:9px 0;border-top:1px solid var(--hair-2)}
.mt-i{flex:1;min-width:0;display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;font-size:var(--t-sm)}
.mt-i .muted{flex-basis:100%}
</style>
