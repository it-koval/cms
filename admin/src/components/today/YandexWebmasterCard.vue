<script setup>
// «Яндекс Вебмастер» on «Сегодня»: ИКС, pages in search, site problems and the top queries of the week. Loaded on its own (api.webmaster.status), so a slow Yandex never holds the rest of the screen;
// a role without the right (403) gets no card at all. What each state draws: yandexWebmaster.js.
import { computed, defineAsyncComponent, onMounted, ref } from 'vue'
import { api } from '@/api/index.js'
import Button from 'primevue/button'
import Card from 'primevue/card'
import Message from 'primevue/message'
import Skeleton from 'primevue/skeleton'
import Tag from 'primevue/tag'
import Icon from '@/components/ui/Icon.vue'
import { chipSeverity } from '@/utils/chipSeverity.js'
import { skeletonRows } from '@/components/ui/skeletonRows.js'
import { useConfirm } from '@/components/ui/useConfirm.js'
import { useToast } from '@/components/ui/useToast.js'
import { fmtD, fmtUpdated } from '@/utils/format.js'
import { t } from '@/i18n/index.js'
import { HOW_TO_TOKEN, bodyKind, failReasonText, isConnected, isExpired, num, periodText, problemGroups, renewsSoon } from './yandexWebmaster.js'

// The token field (Password) and the table of queries (DataTable) are heavy and «Сегодня» is on the first screen: they load when this card first needs them
const YandexTokenForm = defineAsyncComponent(() => import('./YandexTokenForm.vue'))
const YandexQueries = defineAsyncComponent(() => import('./YandexQueries.vue'))

const confirm = useConfirm()
const toast = useToast()

const status = ref(null)
const hidden = ref(false)
const loadError = ref('')
const busy = ref('')
const token = ref('')
const formError = ref('')

function take(body) {
  status.value = body
  loadError.value = ''
}

async function load() {
  try {
    take(await api.webmaster.status())
  } catch (e) {
    if (e.status === 403) hidden.value = true
    else loadError.value = e.message || t('ui.ym_load_failed')
  }
}
onMounted(load)

const kind = computed(() => (status.value ? bodyKind(status.value) : ''))
const connected = computed(() => !!status.value && isConnected(status.value))
const canManage = computed(() => !!status.value && status.value.canManage)
const renewing = computed(() => !!status.value && renewsSoon(status.value))
const showForm = computed(() => canManage.value && (kind.value === 'connect' || kind.value === 'renew' || renewing.value))
const expired = computed(() => !!status.value && isExpired(status.value))
const problems = computed(() => (status.value && status.value.summary ? problemGroups(status.value.summary.problems) : []))
const queries = computed(() => (status.value && status.value.queries ? status.value.queries : null))

async function connect() {
  if (busy.value) return
  if (!token.value.trim()) {
    formError.value = t('ui.ym_token_empty')
    return
  }
  busy.value = 'connect'
  formError.value = ''
  try {
    take(await api.webmaster.connect(token.value.trim()))
    token.value = ''
    toast.show(t('ui.ym_connected_toast'))
  } catch (e) {
    formError.value = e.message
  } finally {
    busy.value = ''
  }
}

async function refresh() {
  if (busy.value) return
  busy.value = 'refresh'
  try {
    take(await api.webmaster.refresh())
  } catch (e) {
    toast.error(e.message)
  } finally {
    busy.value = ''
  }
}

async function disconnect() {
  if (busy.value) return
  const ok = await confirm({ title: t('ui.ym_disconnect_title'), message: t('ui.ym_disconnect_message'), confirmLabel: t('ui.ym_disconnect'), danger: true })
  if (!ok) return
  busy.value = 'disconnect'
  try {
    take(await api.webmaster.disconnect())
    formError.value = ''
    toast.show(t('ui.ym_disconnected_toast'))
  } catch (e) {
    toast.error(e.message)
  } finally {
    busy.value = ''
  }
}
</script>

<template>
  <section v-if="!hidden" class="ym" aria-labelledby="t-ym" :aria-busy="!status && !loadError">
    <h2 id="t-ym">{{ t('ui.ym_title') }}</h2>
    <Card class="ym-card">
      <template #content>
        <Message v-if="loadError" severity="warn" :closable="false">{{ loadError }} <Button size="small" variant="outlined" severity="secondary" :label="t('ui.retry')" @click="load" /></Message>
        <div v-else-if="!status" class="itk-sk" aria-busy="true" :aria-label="t('ui.loading')"><Skeleton v-for="r in skeletonRows(3)" :key="r.key" :width="r.width" :height="r.height" /></div>

        <template v-else>
          <div v-if="connected" class="ym-bar">
            <span class="meta">{{ status.updatedAt ? t('ui.ym_updated', { when: fmtUpdated(status.updatedAt) }) : t('ui.ym_not_updated') }}</span>
            <span class="ym-acts">
              <Button size="small" variant="outlined" severity="secondary" :disabled="!!busy" :label="busy === 'refresh' ? t('ui.ym_refreshing') : t('ui.ym_refresh')" @click="refresh"><template #icon><Icon name="refresh" size="s14" /></template></Button>
              <Button v-if="status.webmasterUrl" as="a" size="small" variant="outlined" severity="secondary" :href="status.webmasterUrl" target="_blank" rel="noopener noreferrer" :label="t('ui.ym_open')"><template #icon><Icon name="external" size="s14" /></template></Button>
              <Button v-if="canManage" size="small" severity="danger" variant="outlined" :disabled="!!busy" :label="t('ui.ym_disconnect')" @click="disconnect" />
            </span>
          </div>

          <Message v-if="status.error" severity="warn" :closable="false" :pt="{ root: { role: 'status', 'aria-live': 'polite' } }">{{ status.error }}</Message>

          <Message v-if="renewing" severity="warn" :closable="false" :pt="{ root: { role: 'status', 'aria-live': 'polite' } }">
            <template #icon><Icon name="clock" size="s16" /></template>
            {{ expired ? t('ui.ym_token_expired', { date: fmtD(status.tokenExpiresAt) }) : t('ui.ym_token_expiring', { date: fmtD(status.tokenExpiresAt) }) }}<template v-if="!canManage"> {{ t('ui.ym_ask_admin_renew') }}</template>
          </Message>

          <!-- not connected / the token is not accepted -->
          <p v-if="kind === 'connect'" class="ym-text">{{ t('ui.ym_intro') }}</p>
          <p v-else-if="kind === 'ask_admin'" class="ym-text">{{ t('ui.ym_intro') }} {{ t('ui.ym_ask_admin') }}</p>
          <Message v-else-if="kind === 'renew'" severity="error" :closable="false" :pt="{ root: { role: 'status', 'aria-live': 'polite' } }">{{ t('ui.ym_token_invalid') }}</Message>
          <p v-else-if="kind === 'ask_admin_renew'" class="ym-text"><Icon name="alert" size="s16" class="ym-ic fail" />{{ t('ui.ym_token_invalid') }} {{ t('ui.ym_ask_admin_renew') }}</p>

          <YandexTokenForm
            v-if="showForm" v-model="token" :error="formError" :busy="!!busy" :token-link="status.tokenLink" :how-to="HOW_TO_TOKEN"
            :label="busy === 'connect' ? t('ui.ym_connecting') : (kind === 'connect' ? t('ui.ym_connect') : t('ui.ym_connect_new'))" @submit="connect"
          />

          <!-- technical states -->
          <p v-if="kind === 'no_address'" class="ym-text">{{ t('ui.ym_no_address') }} <router-link to="/settings/general">{{ t('ui.ym_open_settings') }}</router-link></p>
          <p v-else-if="kind === 'no_http_client'" class="ym-text">{{ t('ui.ym_no_http_client') }}</p>

          <p v-else-if="kind === 'verifying'" class="ym-text"><Icon name="clock" size="s16" class="ym-ic" />{{ t('ui.ym_verifying') }}</p>
          <Message v-else-if="kind === 'verification_failed'" severity="error" :closable="false" :pt="{ root: { role: 'status', 'aria-live': 'polite' } }">
            <b>{{ t('ui.ym_verification_failed') }}</b><br>{{ failReasonText(status.verification && status.verification.failReason) }}
          </Message>

          <!-- the numbers -->
          <p v-else-if="kind === 'ready' && !status.summary && !queries" class="ym-text"><Icon name="clock" size="s16" class="ym-ic" />{{ t('ui.ym_collecting') }}</p>
          <template v-else-if="kind === 'ready'">
            <template v-if="status.summary">
              <div class="ym-stats" role="list">
                <Card v-for="s in [['ui.ym_sqi', status.summary.sqi], ['ui.ym_searchable', status.summary.searchable], ['ui.ym_excluded', status.summary.excluded]]" :key="s[0]" class="ym-tile" role="listitem">
                  <template #content><span class="ym-l">{{ t(s[0]) }}</span><b class="ym-v num">{{ num(s[1]) }}</b></template>
                </Card>
              </div>
              <div class="ym-block">
                <h3>{{ t('ui.ym_problems') }}</h3>
                <ul v-if="problems.length" class="ym-problems">
                  <li v-for="g in problems" :key="g.code"><Tag class="num" :severity="chipSeverity(g.tone)" :value="num(g.count)" />{{ g.label }}</li>
                </ul>
                <p v-else class="ym-ok"><Icon name="check" size="s16" />{{ t('ui.ym_no_problems') }}</p>
              </div>
            </template>
            <p v-else class="ym-text"><Icon name="clock" size="s16" class="ym-ic" />{{ t('ui.ym_collecting') }}</p>

            <div v-if="queries || status.summary" class="ym-block">
              <h3>{{ t('ui.ym_queries') }}<span v-if="queries" class="meta">{{ periodText(queries) }}</span></h3>
              <YandexQueries v-if="queries && queries.rows.length" :rows="queries.rows" />
              <p v-else class="ym-text">{{ t('ui.ym_collecting') }}</p>
            </div>
          </template>
        </template>
      </template>
    </Card>
  </section>
</template>

<style scoped>
.ym-card :deep(.p-card-body){padding:16px}
.ym-card :deep(.p-card-content){display:flex;flex-direction:column;gap:14px}
.grow{flex:1}
.ym-bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px 12px}
.ym-acts{display:flex;flex-wrap:wrap;gap:6px}
.ym-text{display:flex;gap:8px;align-items:flex-start;color:var(--ink-2);font-size:var(--t-sm);line-height:1.45;max-width:62ch;margin:0}
.ym-ic{flex:none;margin-top:1px}
.ym-ic.fail{color:var(--red)}
.ym-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:0}
.ym-tile{min-width:0}
.ym-tile :deep(.p-card-body){padding:10px 12px}
.ym-l{display:block;font-size:var(--t-xs);font-weight:620;color:var(--ink-2)}
.ym-v{display:block;margin:2px 0 0;font-size:24px;font-weight:650;line-height:1.2}
.ym-block h3{font-size:var(--t-sm);font-weight:650;margin:0 0 6px;display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}
.ym-problems{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:6px 16px;font-size:var(--t-sm)}
.ym-problems li{display:flex;align-items:center;gap:8px}
.ym-ok{display:flex;gap:8px;align-items:center;margin:0;font-size:var(--t-sm);color:var(--green)}
@media (max-width:767px){
  .ym-card :deep(.p-card-body){padding:14px}
  .ym-v{font-size:20px}
}
</style>
