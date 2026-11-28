<script setup>
// Route /health — «Разработчику → Состояние сайта». Everything comes from GET health (api.health.report); the person needs the right `dev`
// («Смотреть» to look, «Править» to repeat or drop a failed task, to send a request again and to clear the page cache). Blocks: the queue and its failed tasks, requests that
// were not delivered, the schedule, disk space, versions and updates, the page cache, and the checks of the core and of the extensions.
import { computed, onMounted, ref } from 'vue'
import Button from 'primevue/button'
import Card from 'primevue/card'
import Chip from 'primevue/chip'
import Column from 'primevue/column'
import Message from 'primevue/message'
import ProgressBar from 'primevue/progressbar'
import Skeleton from 'primevue/skeleton'
import Tag from 'primevue/tag'
import Icon from '@/components/ui/Icon.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import AdaptiveTable from '@/components/ui/AdaptiveTable.vue'
import { chipSeverity } from '@/utils/chipSeverity.js'
import { tip } from '@/primevue/tip.js'
import { skeletonRows } from '@/components/ui/skeletonRows.js'
import { api } from '@/api/index.js'
import { can } from '@/stores/app.js'
import { useToast } from '@/components/ui/useToast.js'
import { useConfirm } from '@/components/ui/useConfirm.js'
import { fmtDT } from '@/utils/format.js'
import { checkChip } from '@/components/settings/healthChecks.js'
import { resendOutcome } from '@/composables/requestMeta.js'
import { formatNumber, t } from '@/i18n/index.js'

const toast = useToast()
const confirm = useConfirm()

const data = ref(null)
const loading = ref(true)
const error = ref('')
const busy = ref('') // 'retry:7' · 'delete:7' · 'resend:12' · 'updates' · 'cache'
const canAct = computed(() => can('dev', 'edit'))

async function load({ silent = false } = {}) {
  if (!silent) loading.value = true
  error.value = ''
  try {
    data.value = await api.health.report()
  } catch (e) {
    error.value = e.message || t('settings.health_load_failed')
  } finally {
    loading.value = false
  }
}
onMounted(load)

const STATUS = {
  ok: { chip: 'pub', icon: 'check', severity: 'success', title: t('settings.health_ok_title'), text: t('settings.health_ok_text') },
  warn: { chip: 'warn', icon: 'warn', severity: 'warn', title: t('settings.health_warn_title'), text: t('settings.health_warn_text') },
  fail: { chip: 'fail', icon: 'alert', severity: 'error', title: t('settings.health_fail_title'), text: t('settings.health_fail_text') },
}
const status = computed(() => STATUS[data.value?.status] || STATUS.ok)

const failed = computed(() => data.value?.messenger.failed)
const waitingTotal = computed(() => (data.value?.messenger.queues || []).reduce((n, q) => n + (q.waiting || 0), 0))

function fmtBytes(n) {
  if (n == null) return '—'
  const gb = n / 1024 ** 3
  if (gb >= 1) return t('settings.health_gb', { value: formatNumber(Math.round(gb * 10) / 10) })
  return t('settings.health_mb', { value: formatNumber(Math.round(n / 1024 ** 2)) })
}
// the sentence that holds a link: the text is cut at {link}, the link stands between the halves
const requestsNote = t('settings.health_req_note').split('{link}')
const toneColor = (d) => (d.status === 'fail' ? 'var(--red)' : d.status === 'warn' ? 'var(--amber)' : 'var(--green)')

async function act(key, fn, done) {
  if (busy.value) return
  busy.value = key
  try {
    await fn()
    if (done) toast.show(done)
    await load({ silent: true })
  } catch (e) {
    toast.error(e.message || t('settings.health_action_failed'))
    await load({ silent: true })
  } finally {
    busy.value = ''
  }
}
const retry = (m) => act('retry:' + m.id, () => api.health.retry(m.id), t('settings.health_retried'))
async function drop(m) {
  const ok = await confirm({
    title: t('settings.health_drop_title'),
    message: t('settings.health_drop_message', { label: m.label }),
    confirmLabel: t('settings.delete'), cancelLabel: t('settings.health_drop_cancel'), danger: true,
  })
  if (ok) await act('delete:' + m.id, () => api.health.remove(m.id), t('settings.health_dropped'))
}
async function resend(r) {
  if (busy.value) return
  busy.value = 'resend:' + r.id
  try {
    const outcome = resendOutcome(await api.health.resendRequest(r.id))
    if (outcome.state === 'queued') toast.show(t('ui.rd_queued'))
    else if (outcome.state === 'sent') toast.show(t('settings.health_resent', { id: r.id }))
    else if (outcome.state === 'pending') toast.error(t('settings.health_resend_pending'))
    else toast.error(outcome.error || t('settings.health_resend_failed'))
  } catch (e) {
    toast.error(e.message || t('settings.health_resend_failed'))
  } finally {
    busy.value = ''
    await load({ silent: true })
  }
}
const clearCache = () => act('cache', () => api.health.clearPageCache(), t('settings.health_cache_cleared'))
async function checkUpdates() {
  if (busy.value) return
  busy.value = 'updates'
  try {
    const res = await api.health.refreshUpdates()
    data.value = { ...data.value, updates: res.updates }
  } catch (e) {
    toast.error(e.message || t('settings.health_updates_failed'))
  } finally {
    busy.value = ''
  }
}
</script>

<template>
  <div class="page">
    <div class="page-h">
      <div>
        <h1>{{ t('settings.health_title') }}</h1>
        <p class="sub">{{ t('settings.health_sub') }}</p>
      </div>
      <div class="actions">
        <span v-if="data" class="muted hl-time">{{ t('settings.health_generated', { time: fmtDT(data.generatedAt) }) }}</span>
        <Button variant="outlined" severity="secondary" :loading="loading" :label="t('settings.health_refresh')" @click="load()"><template #icon><Icon name="refresh" size="s14" /></template></Button>
      </div>
    </div>

    <Card v-if="loading && !data" class="hl-pad" aria-busy="true"><template #content><div class="itk-sk" aria-busy="true" :aria-label="t('ui.loading')"><Skeleton v-for="r in skeletonRows(8)" :key="r.key" :width="r.width" :height="r.height" /></div></template></Card>
    <Message v-else-if="error && !data" severity="error" :closable="false">{{ error }} <Button size="small" variant="outlined" severity="secondary" :label="t('settings.retry')" @click="load()" /></Message>

    <template v-else-if="data">
      <Message class="hl-top" :severity="status.severity" :closable="false" :pt="{ root: { role: 'status', 'aria-live': 'polite' } }">
        <template #icon><Icon :name="status.icon" size="s16" /></template>
        <span><b>{{ status.title }}.</b> {{ status.text }}</span>
      </Message>

      <section aria-labelledby="hl-queue">
        <Card class="hl-block">
          <template #title>
            <header class="hl-h">
              <h2 id="hl-queue">{{ t('settings.health_queue_title') }}</h2>
              <Tag v-if="failed.available" :severity="chipSeverity(failed.total ? 'fail' : 'pub')" :value="failed.total ? t('settings.health_failed_count', { total: failed.total }) : t('settings.health_none_failed')" />
            </header>
          </template>
          <template #content>
            <p class="hl-note">{{ t('settings.health_queue_note') }}</p>
            <ul v-if="data.messenger.queues.length" class="hl-queues">
              <li v-for="q in data.messenger.queues" :key="q.name">
                <Chip>
                  <code>{{ q.name }}</code>
                  <span v-if="q.error" class="hl-qerr">{{ q.error }}</span>
                  <span v-else class="num">{{ q.waiting ? t('settings.health_waiting', { count: q.waiting }) : t('settings.health_nothing_waiting') }}</span>
                </Chip>
              </li>
            </ul>
            <p v-if="waitingTotal > 20" class="hl-note hl-warn"><Icon name="warn" size="s14" />{{ t('settings.health_queue_many') }}</p>

            <Message v-if="failed.error" class="hl-in" severity="error" :closable="false">{{ failed.error }}</Message>
            <div v-else-if="!failed.available" class="hl-note">{{ t('settings.health_failed_storage') }}</div>
            <AdaptiveTable v-else-if="failed.items.length" :value="failed.items" data-key="id" :aria-label="t('settings.health_failed_table')">
              <Column :header="t('settings.health_col_task')"><template #body="{ data: m }"><b>{{ m.label }}</b></template></Column>
              <Column :header="t('settings.health_col_what')" body-class="hl-err"><template #body="{ data: m }"><span v-tooltip.top="tip(m.errorClass)">{{ m.error || t('settings.health_no_reason') }}</span></template></Column>
              <Column :header="t('settings.health_col_tries')" body-class="nw num"><template #body="{ data: m }">{{ m.retries }}</template></Column>
              <Column :header="t('settings.health_col_when')" body-class="nw num"><template #body="{ data: m }">{{ m.failedAt ? fmtDT(m.failedAt) : '—' }}</template></Column>
              <Column v-if="canAct" body-class="nw hl-act">
                <template #body="{ data: m }">
                  <Button size="small" variant="outlined" severity="secondary" :loading="busy === 'retry:' + m.id" :disabled="!!busy" :label="t('settings.retry')" @click="retry(m)"><template #icon><Icon name="refresh" size="s14" /></template></Button>
                  <Button size="small" severity="danger" variant="outlined" :loading="busy === 'delete:' + m.id" :disabled="!!busy" :label="t('settings.delete')" @click="drop(m)"><template #icon><Icon name="trash" size="s14" /></template></Button>
                </template>
              </Column>
              <template #card="{ data: m }">
                <div class="hl-c">
                  <b>{{ m.label }}</b>
                  <span class="hl-err">{{ m.error || t('settings.health_no_reason') }}</span>
                  <span class="hl-c-s">{{ t('settings.health_col_tries') }}: {{ m.retries }} · <span class="num">{{ m.failedAt ? fmtDT(m.failedAt) : '—' }}</span></span>
                  <span v-if="canAct" class="hl-act">
                    <Button size="small" variant="outlined" severity="secondary" :loading="busy === 'retry:' + m.id" :disabled="!!busy" :label="t('settings.retry')" @click="retry(m)"><template #icon><Icon name="refresh" size="s14" /></template></Button>
                    <Button size="small" severity="danger" variant="outlined" :loading="busy === 'delete:' + m.id" :disabled="!!busy" :label="t('settings.delete')" @click="drop(m)"><template #icon><Icon name="trash" size="s14" /></template></Button>
                  </span>
                </div>
              </template>
            </AdaptiveTable>
            <EmptyState v-else icon="check" :title="t('settings.health_failed_empty_title')" :text="t('settings.health_failed_empty_text')" />
            <p v-if="failed.available && failed.total > failed.items.length" class="hl-note">{{ t('settings.health_failed_shown', { shown: failed.items.length, total: failed.total }) }}</p>
          </template>
        </Card>
      </section>

      <section aria-labelledby="hl-req">
        <Card class="hl-block">
          <template #title>
            <header class="hl-h">
              <h2 id="hl-req">{{ t('settings.health_req_title') }}</h2>
              <Tag :severity="chipSeverity(data.requests.failed ? 'fail' : 'pub')" :value="data.requests.failed ? t('settings.health_req_failed_count', { total: data.requests.failed }) : t('settings.health_req_all_ok')" />
            </header>
          </template>
          <template #content>
            <AdaptiveTable v-if="data.requests.items.length" :value="data.requests.items" data-key="id" :aria-label="t('settings.health_req_table')">
              <Column :header="t('settings.health_col_no')" body-class="nw num"><template #body="{ data: r }">{{ r.id }}</template></Column>
              <Column :header="t('settings.health_col_form')"><template #body="{ data: r }">{{ r.form }}</template></Column>
              <Column :header="t('settings.health_col_when')" body-class="nw num"><template #body="{ data: r }">{{ fmtDT(r.dt) }}</template></Column>
              <Column :header="t('settings.health_col_error')" body-class="hl-err"><template #body="{ data: r }">{{ r.error || t('settings.health_no_reason') }}</template></Column>
              <Column v-if="canAct" body-class="nw hl-act">
                <template #body="{ data: r }">
                  <Tag v-if="r.queuedChannels?.length" severity="secondary" role="status" :value="t('ui.rd_queued')" />
                  <Button v-if="r.canResend !== false" size="small" variant="outlined" severity="secondary" :loading="busy === 'resend:' + r.id" :disabled="!!busy" :label="t('settings.health_resend')" @click="resend(r)"><template #icon><Icon name="send" size="s14" /></template></Button>
                </template>
              </Column>
              <template #card="{ data: r }">
                <div class="hl-c">
                  <b><span>{{ t('settings.health_col_no') + ' ' }}</span><span class="num">{{ r.id }}</span> · {{ r.form }}</b>
                  <span class="hl-c-s num">{{ fmtDT(r.dt) }}</span>
                  <span class="hl-err">{{ r.error || t('settings.health_no_reason') }}</span>
                  <span v-if="canAct" class="hl-act">
                    <Tag v-if="r.queuedChannels?.length" severity="secondary" role="status" :value="t('ui.rd_queued')" />
                    <Button v-if="r.canResend !== false" size="small" variant="outlined" severity="secondary" :loading="busy === 'resend:' + r.id" :disabled="!!busy" :label="t('settings.health_resend')" @click="resend(r)"><template #icon><Icon name="send" size="s14" /></template></Button>
                  </span>
                </div>
              </template>
            </AdaptiveTable>
            <EmptyState v-else icon="check" :title="t('settings.health_req_empty_title')" :text="t('settings.health_req_empty_text')" />
            <p v-if="data.requests.items.length" class="hl-note">
              {{ requestsNote[0] }}<router-link to="/requests?status=failed">{{ t('settings.health_req_link') }}</router-link>{{ requestsNote[1] }}
            </p>
          </template>
        </Card>
      </section>

      <section aria-labelledby="hl-sched">
        <Card class="hl-block">
          <template #title><header class="hl-h"><h2 id="hl-sched">{{ t('settings.health_sched_title') }}</h2></header></template>
          <template #content>
            <AdaptiveTable v-if="data.schedules.items.length" :value="data.schedules.items" data-key="schedule" :aria-label="t('settings.health_sched_table')">
              <Column :header="t('settings.health_col_schedule')"><template #body="{ data: s }"><b>{{ s.schedule }}</b></template></Column>
              <Column :header="t('settings.health_col_often')"><template #body="{ data: s }">{{ s.trigger }}</template></Column>
              <Column :header="t('settings.health_col_next')" body-class="nw num"><template #body="{ data: s }">{{ s.next ? fmtDT(s.next) : '—' }}</template></Column>
              <template #card="{ data: s }">
                <div class="hl-c">
                  <b>{{ s.schedule }}</b>
                  <span class="hl-c-s">{{ s.trigger }}</span>
                  <span class="hl-c-s">{{ t('settings.health_col_next') }}: <span class="num">{{ s.next ? fmtDT(s.next) : '—' }}</span></span>
                </div>
              </template>
            </AdaptiveTable>
            <EmptyState v-else icon="clock" :title="t('settings.health_sched_empty_title')" :text="t('settings.health_sched_empty_text')" />
          </template>
        </Card>
      </section>

      <section aria-labelledby="hl-disk">
        <Card class="hl-block">
          <template #title><header class="hl-h"><h2 id="hl-disk">{{ t('settings.health_disk_title') }}</h2></header></template>
          <template #content>
            <ul class="hl-disks">
              <li v-for="d in data.disk" :key="d.key">
                <div class="hl-disk-h">
                  <b>{{ d.label }}</b>
                  <span v-if="d.total != null" class="num muted">{{ t('settings.health_disk_free', { free: fmtBytes(d.free), total: fmtBytes(d.total) }) }}</span>
                  <span v-else class="muted">{{ t('settings.health_disk_unknown') }}</span>
                </div>
                <ProgressBar v-if="d.total != null" :value="d.usedPct" :show-value="false" :dt="{ value: { background: toneColor(d) } }" :aria-label="t('settings.health_disk_used', { percent: d.usedPct })" />
                <p v-if="d.status !== 'ok' && d.total != null" class="hl-note hl-warn"><Icon name="warn" size="s14" />{{ t('settings.health_disk_low') }}</p>
              </li>
            </ul>
          </template>
        </Card>
      </section>

      <section aria-labelledby="hl-ver">
        <Card class="hl-block">
          <template #title><header class="hl-h"><h2 id="hl-ver">{{ t('settings.health_versions_title') }}</h2></header></template>
          <template #content>
            <dl class="hl-ver">
              <div><dt>PHP</dt><dd class="num">{{ data.versions.php }}</dd></div>
              <div><dt>Symfony</dt><dd class="num">{{ data.versions.symfony }}</dd></div>
              <div><dt>ITK CMS</dt><dd class="num">{{ data.versions.itk || t('settings.health_unknown') }}<span v-if="data.versions.itkReference" class="muted"> · {{ data.versions.itkReference }}</span></dd></div>
            </dl>
            <Message class="hl-upd" severity="secondary" :closable="false">
              <template #icon><Icon :name="data.updates.hasUpdate ? 'upload' : 'info'" size="s16" /></template>
              <span><b>{{ t('settings.health_updates_label') }}</b> {{ data.updates.message }}<template v-if="data.updates.checkedAt"> <span class="muted">{{ t('settings.health_checked_at', { time: fmtDT(data.updates.checkedAt) }) }}</span></template></span>
              <Button v-if="data.updates.enabled && canAct" class="hl-upd-b" size="small" variant="outlined" severity="secondary" :loading="busy === 'updates'" :disabled="!!busy" :label="t('settings.health_check_now')" @click="checkUpdates" />
            </Message>
          </template>
        </Card>
      </section>

      <section aria-labelledby="hl-cache">
        <Card class="hl-block">
          <template #title><header class="hl-h"><h2 id="hl-cache">{{ t('settings.health_cache_title') }}</h2></header></template>
          <template #content>
            <p class="hl-note">{{ t('settings.health_cache_note') }}</p>
            <div v-if="canAct" class="hl-in">
              <Button size="small" variant="outlined" severity="secondary" :loading="busy === 'cache'" :disabled="!!busy" :label="t('settings.health_cache_clear')" @click="clearCache"><template #icon><Icon name="refresh" size="s14" /></template></Button>
            </div>
          </template>
        </Card>
      </section>

      <section aria-labelledby="hl-checks">
        <Card class="hl-block">
          <template #title><header class="hl-h"><h2 id="hl-checks">{{ t('settings.health_checks_title') }}</h2></header></template>
          <template #content>
            <ul v-if="data.checks.length" class="hl-checks">
              <li v-for="c in data.checks" :key="c.name">
                <Tag class="hl-ctag" :severity="chipSeverity(checkChip(c.status, t)[0])" :value="checkChip(c.status, t)[1]" />
                <b>{{ c.name }}</b>
                <span class="muted">{{ c.message }}</span>
              </li>
            </ul>
            <EmptyState v-else icon="check" :title="t('settings.health_checks_empty_title')" :text="t('settings.health_checks_empty_text')" />
          </template>
        </Card>
      </section>
    </template>
  </div>
</template>

<style scoped>
.hl-time { font-size: var(--t-sm); }
.hl-pad :deep(.p-card-body) { padding: 14px; }
.hl-top { margin-bottom: 16px; }
.hl-block { margin-bottom: 16px; }
.hl-block :deep(.p-card-body) { padding: 0 0 6px; }
.hl-h { display: flex; align-items: center; gap: 10px; padding: 14px 16px 4px; }
.hl-h h2 { font-size: var(--t-md); font-weight: 650; }
.hl-note { margin: 4px 16px 10px; color: var(--ink-2); font-size: var(--t-sm); max-width: 72ch; }
.hl-warn { display: flex; align-items: center; gap: 6px; color: var(--amber); }
.hl-in { margin: 4px 16px 12px; }
.hl-queues { list-style: none; margin: 4px 16px 10px; padding: 0; display: flex; flex-wrap: wrap; gap: 8px; }
.hl-qerr { color: var(--red); }
:deep(.hl-err) { max-width: 46ch; overflow-wrap: anywhere; color: var(--ink-2); }
:deep(.hl-act) { display: flex; gap: 6px; justify-content: flex-end; align-items: center; flex-wrap: wrap; }
.hl-c { display: flex; flex-direction: column; gap: 3px; }
.hl-c-s { font-size: var(--t-sm); color: var(--ink-2); }
.hl-c :deep(.hl-act) { justify-content: flex-start; margin-top: 4px; }
.hl-disks { list-style: none; margin: 0; padding: 4px 16px 12px; display: grid; gap: 14px; }
.hl-disk-h { display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 6px; }
.hl-ver { display: flex; flex-wrap: wrap; gap: 8px 32px; margin: 4px 16px 12px; }
.hl-ver dt { color: var(--ink-2); font-size: var(--t-sm); }
.hl-ver dd { margin: 0; font-weight: 620; }
.hl-upd { margin: 0 16px 12px; font-size: var(--t-sm); }
.hl-upd-b { margin-left: auto; }
.hl-checks { list-style: none; margin: 4px 0 8px; padding: 0; }
.hl-checks li { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 9px 16px; border-top: 1px solid var(--hair); }
.hl-checks li:first-child { border-top: 0; }
.hl-ctag { min-width: 78px; justify-content: center; }
</style>
