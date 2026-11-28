<script setup>
// Настройки → ИИ-ассистенты (area set:mcp, administrators by default): the switch for the whole site (off by default), how to connect Claude and other assistants, and the keys of every person.
// Everything is saved at once. The keys themselves are made by each person in «Мой профиль»; here an administrator can only stop them («Отозвать»).
// While the switch is off /mcp does not exist and no key works.
import { computed, onMounted, ref } from 'vue'
import { api } from '@/api/index.js'
import { can } from '@/stores/app.js'
import Accordion from 'primevue/accordion'
import AccordionContent from 'primevue/accordioncontent'
import AccordionHeader from 'primevue/accordionheader'
import AccordionPanel from 'primevue/accordionpanel'
import Button from 'primevue/button'
import Card from 'primevue/card'
import Column from 'primevue/column'
import InputGroup from 'primevue/inputgroup'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import Tag from 'primevue/tag'
import Icon from '@/components/ui/Icon.vue'
import AdaptiveTable from '@/components/ui/AdaptiveTable.vue'
import PanelError from './PanelError.vue'
import PanelLoading from './PanelLoading.vue'
import { STATUS_PT } from './messagePt.js'
import { useClipboard } from './useClipboard.js'
import EmptyState from '@/components/ui/EmptyState.vue'
import ReadOnlyNote from '@/components/ui/ReadOnlyNote.vue'
import { useToast } from '@/components/ui/useToast.js'
import { useConfirm } from '@/components/ui/useConfirm.js'
import { fmtD, fmtDT } from '@/utils/format.js'
import { t } from '@/i18n/index.js'

const toast = useToast()
const confirm = useConfirm()
const canEdit = computed(() => can('set:mcp', 'edit'))

const loading = ref(true)
const loadError = ref('')
const state = ref(null)
const busy = ref('')

async function load() {
  loading.value = true
  try {
    state.value = await api.mcp.get()
    loadError.value = ''
  } catch (e) {
    loadError.value = e.message || t('integrations.mcp_load_failed')
  } finally {
    loading.value = false
  }
}
onMounted(load)

async function turn(on) {
  if (busy.value) return
  if (on && !(await confirm({
    title: t('integrations.mcp_on_title'),
    message: t('integrations.mcp_on_message'),
    confirmLabel: t('integrations.mcp_on_confirm'), cancelLabel: t('integrations.mcp_on_cancel'),
  }))) return
  if (!on && !(await confirm({
    title: t('integrations.mcp_off_title'),
    message: t('integrations.mcp_off_message'),
    confirmLabel: t('integrations.mcp_off_confirm'), cancelLabel: t('integrations.btn_keep'), danger: true,
  }))) return
  busy.value = 'switch'
  try {
    state.value = await api.mcp.setEnabled(on)
    toast.show(on ? t('integrations.mcp_enabled_toast') : t('integrations.mcp_disabled_toast'))
  } catch (e) {
    toast.error(e.message || t('integrations.mcp_switch_failed'))
  } finally {
    busy.value = ''
  }
}

async function revoke(token) {
  if (!(await confirm({
    title: t('integrations.mcp_revoke_title', { name: token.name }),
    message: t('integrations.mcp_revoke_message', { owner: token.owner.name || token.owner.email }),
    confirmLabel: t('integrations.mcp_revoke_btn'), cancelLabel: t('integrations.btn_keep'), danger: true,
  }))) return
  busy.value = token.id
  try {
    state.value = await api.mcp.revoke(token.id)
    toast.show(t('integrations.mcp_revoked'))
  } catch (e) {
    toast.error(e.message || t('integrations.mcp_revoke_failed'))
  } finally {
    busy.value = ''
  }
}

const scopeLabel = computed(() => Object.fromEntries((state.value ? state.value.scopes : []).map((s) => [s.key, s.label])))
const stateText = { active: t('integrations.mcp_state_active'), expired: t('integrations.mcp_state_expired'), revoked: t('integrations.mcp_state_revoked') }
const stateSeverity = { active: 'success', expired: 'warn', revoked: 'danger' }

const url = computed(() => (state.value ? state.value.endpoint : ''))
const KEY = t('integrations.mcp_key_placeholder')
const connectIntro = t('integrations.mcp_connect_intro', { key: '\u0000' }).split('\u0000') // the key sits in a <code>: the sentence is one text, cut at the place
const examples = computed(() => [
  {
    id: 'code', title: 'Claude Code',
    note: t('integrations.mcp_ex_code_note'),
    text: `claude mcp add --transport http mysite ${url.value} --header "Authorization: Bearer ${KEY}"`,
  },
  {
    id: 'desktop', title: 'Claude Desktop',
    note: t('integrations.mcp_ex_desktop_note'),
    text: JSON.stringify({ mcpServers: { mysite: { command: 'npx', args: ['-y', 'mcp-remote', url.value, '--header', 'Authorization:${AUTH_HEADER}'], env: { AUTH_HEADER: `Bearer ${KEY}` } } } }, null, 2),
  },
  {
    id: 'cursor', title: 'Cursor',
    note: t('integrations.mcp_ex_cursor_note'),
    text: JSON.stringify({ mcpServers: { mysite: { url: url.value, headers: { Authorization: 'Bearer ${env:ITK_MCP_TOKEN}' } } } }, null, 2),
  },
  {
    id: 'vscode', title: 'VS Code',
    note: t('integrations.mcp_ex_vscode_note'),
    text: JSON.stringify({ servers: { mysite: { type: 'http', url: url.value, headers: { Authorization: 'Bearer ${input:itk-key}' } } }, inputs: [{ type: 'promptString', id: 'itk-key', description: t('integrations.mcp_ex_vscode_input'), password: true }] }, null, 2),
  },
  {
    id: 'claudeai', title: t('integrations.mcp_ex_claudeai_title'),
    note: t('integrations.mcp_ex_claudeai_note'),
    text: `Authorization: Bearer ${KEY}`,
  },
  {
    id: 'stdio', title: t('integrations.mcp_ex_stdio_title'),
    note: t('integrations.mcp_ex_stdio_note'),
    text: JSON.stringify({ mcpServers: { mysite: { command: 'docker', args: ['compose', '--project-directory', '/path/to/site', 'exec', '-T', '-e', 'ITK_MCP_TOKEN', 'php', 'bin/console', 'itk:mcp'], env: { ITK_MCP_TOKEN: KEY } } } }, null, 2),
  },
])

const clipboard = useClipboard()
const copy = (text, done) => clipboard.copy(text, done, t('integrations.mcp_copy_failed'))

const groups = computed(() => {
  const tools = state.value ? state.value.tools : []
  return [
    { key: 'read', title: t('integrations.mcp_group_read'), names: tools.filter((x) => x.scope === 'read').map((x) => x.name) },
    { key: 'write', title: t('integrations.mcp_group_write'), names: tools.filter((x) => x.scope === 'write').map((x) => x.name) },
    { key: 'publish', title: t('integrations.mcp_group_publish'), names: tools.filter((x) => x.scope === 'publish').map((x) => x.name) },
    { key: 'requests', title: t('integrations.mcp_group_requests'), names: tools.filter((x) => x.scope === 'requests').map((x) => x.name) },
  ].filter((g) => g.names.length)
})
const active = computed(() => (state.value ? state.value.tokens.filter((x) => x.state === 'active').length : 0))
</script>
<template>
  <div class="mcp">
    <ReadOnlyNote v-if="!loading && !loadError && !canEdit" :text="t('integrations.mcp_readonly')" />
    <PanelLoading v-if="loading" :rows="5" />
    <PanelError v-else-if="loadError" :text="loadError" :retry-label="t('integrations.btn_retry')" @retry="load" />
    <template v-else>
      <Card class="st-card" role="region" aria-labelledby="mcp-h">
        <template #title><h2 id="mcp-h">{{ t('integrations.mcp_title') }} <Tag :severity="state.enabled ? 'success' : 'secondary'" :value="state.enabled ? t('integrations.mcp_on') : t('integrations.mcp_off')" /></h2></template>
        <template #subtitle>{{ t('integrations.mcp_intro') }}</template>
        <template #content>
          <div :class="['mcp-row', { 'ro-zone': !canEdit }]" :inert="!canEdit || undefined">
            <template v-if="canEdit">
              <Button v-if="!state.enabled" type="button" :loading="busy === 'switch'" :label="t('integrations.mcp_btn_on')" @click="turn(true)" />
              <Button v-else type="button" variant="outlined" severity="secondary" :loading="busy === 'switch'" :label="t('integrations.mcp_btn_off')" @click="turn(false)" />
            </template>
            <span class="muted">{{ state.enabled ? t('integrations.mcp_active_keys', { count: active }) : t('integrations.mcp_off_note') }}</span>
          </div>
          <Message class="mcp-warn" severity="warn" :closable="false" :pt="STATUS_PT">
            <template #icon><Icon name="alert" size="s16" /></template>
            {{ t('integrations.mcp_warn') }}
          </Message>
        </template>
      </Card>

      <Card class="st-card" role="region" aria-labelledby="mcp-c">
        <template #title><h2 id="mcp-c">{{ t('integrations.mcp_connect_title') }}</h2></template>
        <template #subtitle>{{ connectIntro[0] }}<code>{{ KEY }}</code>{{ connectIntro[1] }}</template>
        <template #content>
          <div class="mcp-url">
            <label class="sr" for="mcp-url">{{ t('integrations.mcp_url_label') }}</label>
            <InputGroup>
              <InputText id="mcp-url" type="text" readonly :model-value="url" spellcheck="false" @focus="$event.target.select()" />
              <Button type="button" variant="outlined" severity="secondary" :label="t('integrations.btn_copy')" @click="copy(url, t('integrations.mcp_url_copied'))">
                <template #icon="slot"><Icon :class="slot.class" name="copy" size="s14" /></template>
              </Button>
            </InputGroup>
          </div>
          <div v-for="ex in examples" :key="ex.id" class="mcp-ex">
            <div class="mcp-ex-h">
              <b>{{ ex.title }}</b>
              <Button type="button" size="small" variant="outlined" severity="secondary" :label="t('integrations.btn_copy')" @click="copy(ex.text, t('integrations.mcp_copied'))">
                <template #icon="slot"><Icon :class="slot.class" name="copy" size="s14" /></template>
              </Button>
            </div>
            <p class="muted">{{ ex.note }}</p>
            <pre class="mcp-code" tabindex="0"><code>{{ ex.text }}</code></pre>
          </div>
          <Message v-if="state.toolsError" class="mcp-tools-error" severity="error" size="small" :closable="false">{{ t('integrations.mcp_tools_broken', { error: state.toolsError }) }}</Message>
          <Accordion v-if="groups.length" class="mcp-tools" value="">
            <AccordionPanel value="tools">
              <AccordionHeader>{{ t('integrations.mcp_tools_summary', { count: state.tools.length }) }}</AccordionHeader>
              <AccordionContent>
                <dl>
                  <template v-for="g in groups" :key="g.key"><dt>{{ g.title }}</dt><dd>{{ g.names.join(', ') }}</dd></template>
                </dl>
              </AccordionContent>
            </AccordionPanel>
          </Accordion>
        </template>
      </Card>

      <Card class="st-card" role="region" aria-labelledby="mcp-k">
        <template #title><h2 id="mcp-k">{{ t('integrations.mcp_keys_title') }}</h2></template>
        <template #subtitle>{{ t('integrations.mcp_keys_intro') }}</template>
        <template #content>
          <div v-if="!state.tokens.length" class="mcp-empty"><EmptyState icon="key" :title="t('integrations.mcp_empty_title')" :text="t('integrations.mcp_empty_text')" /></div>
          <AdaptiveTable v-else class="mcp-tbl" :value="state.tokens" data-key="id" size="small" :table-props="{ 'aria-label': t('integrations.mcp_table_aria') }">
            <Column :header="t('integrations.mcp_col_key')">
              <template #body="{ data: tok }"><b>{{ tok.name }}</b> <span class="muted num">…{{ tok.hint }}</span><br><Tag :severity="stateSeverity[tok.state]" :value="stateText[tok.state]" /></template>
            </Column>
            <Column :header="t('integrations.mcp_col_owner')">
              <template #body="{ data: tok }">{{ tok.owner.name || tok.owner.email }}<template v-if="tok.owner.blocked"> <Tag severity="danger" :value="t('integrations.mcp_blocked')" /></template></template>
            </Column>
            <Column :header="t('integrations.mcp_col_scopes')">
              <template #body="{ data: tok }">{{ tok.scopes.map((s) => scopeLabel[s] || s).join(', ') }}</template>
            </Column>
            <Column :header="t('integrations.mcp_col_last')" class="nw num">
              <template #body="{ data: tok }">{{ tok.lastUsedAt ? fmtDT(tok.lastUsedAt) : t('integrations.mcp_never_used') }}</template>
            </Column>
            <Column :header="t('integrations.mcp_col_expires')" class="nw num">
              <template #body="{ data: tok }">{{ tok.expiresAt ? fmtD(tok.expiresAt) : t('integrations.mcp_no_expiry') }}</template>
            </Column>
            <Column class="nw">
              <template #body="{ data: tok }">
                <Button v-if="canEdit && tok.state === 'active'" type="button" size="small" variant="outlined" severity="secondary" :loading="busy === tok.id" :label="t('integrations.mcp_revoke_btn')" @click="revoke(tok)" />
              </template>
            </Column>
            <template #card="{ data: tok }">
              <div class="mcp-card">
                <div class="mcp-card-top">
                  <span><b>{{ tok.name }}</b> <span class="muted num">…{{ tok.hint }}</span></span>
                  <Tag :severity="stateSeverity[tok.state]" :value="stateText[tok.state]" />
                </div>
                <div class="mcp-card-sub">{{ tok.owner.name || tok.owner.email }}<template v-if="tok.owner.blocked"> <Tag severity="danger" :value="t('integrations.mcp_blocked')" /></template></div>
                <div class="mcp-card-sub">{{ tok.scopes.map((s) => scopeLabel[s] || s).join(', ') }}</div>
                <div class="mcp-card-sub num">{{ t('integrations.mcp_col_last') }}: {{ tok.lastUsedAt ? fmtDT(tok.lastUsedAt) : t('integrations.mcp_never_used') }} · {{ t('integrations.mcp_col_expires') }}: {{ tok.expiresAt ? fmtD(tok.expiresAt) : t('integrations.mcp_no_expiry') }}</div>
                <Button v-if="canEdit && tok.state === 'active'" type="button" size="small" variant="outlined" severity="secondary" :loading="busy === tok.id" :label="t('integrations.mcp_revoke_btn')" @click="revoke(tok)" />
              </div>
            </template>
          </AdaptiveTable>
        </template>
      </Card>
    </template>
  </div>
</template>

<style scoped>
.mcp-row{display:flex;align-items:center;flex-wrap:wrap;gap:12px;margin:6px 0 12px}
.mcp-warn{margin:0 0 6px}
.mcp-url{margin:4px 0 14px}
.mcp-url :deep(.p-inputtext){flex:1;min-width:0;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:var(--t-sm)}
.mcp-ex{padding:10px 0 4px;border-top:1px solid var(--hair-2)}
.mcp-ex-h{display:flex;align-items:center;justify-content:space-between;gap:10px}
.mcp-ex p{margin:4px 0 8px;font-size:var(--t-sm);max-width:70ch}
.mcp-code{margin:0 0 10px;padding:10px 12px;background:var(--hair-2);border-radius:var(--r);overflow:auto;font:var(--t-xs)/1.5 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;white-space:pre}
.mcp-tools-error{margin:6px 0 10px;word-break:break-word}
.mcp-tools{margin:6px 0 10px;font-size:var(--t-sm)}
.mcp-tools dl{display:grid;grid-template-columns:max-content minmax(0,1fr);gap:6px 14px;margin:8px 0 0}
.mcp-tools dt{font-weight:600}
.mcp-tools dd{margin:0;color:var(--ink-2);word-break:break-word}
.mcp-tbl{margin-bottom:8px}
.mcp-empty{margin:0 -12px}
.mcp-card{display:flex;flex-direction:column;gap:4px;align-items:flex-start}
.mcp-card-top{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%}
.mcp-card-sub{font-size:var(--t-sm);color:var(--ink-2)}
.mcp-card :deep(.p-button){margin-top:6px}
@media (max-width:767px){.mcp-tools dl{grid-template-columns:1fr}}
</style>
