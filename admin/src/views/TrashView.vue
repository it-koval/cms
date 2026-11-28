<script setup>
// Route /trash?kind=page|item&key=<шаблон или коллекция> — «Корзина»: удалённые страницы и записи, которые можно вернуть.
// The list comes from the history (entries with the action «удалено» that nobody has restored). «Вернуть» brings the page or record back as a DRAFT
// (the server puts it where it was; if its place is gone, at the top level) and opens it. Rights: what the person may see; returning needs «Править».
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Button from 'primevue/button'
import Card from 'primevue/card'
import Column from 'primevue/column'
import Message from 'primevue/message'
import SelectButton from 'primevue/selectbutton'
import Skeleton from 'primevue/skeleton'
import Tag from 'primevue/tag'
import Icon from '@/components/ui/Icon.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import AdaptiveTable from '@/components/ui/AdaptiveTable.vue'
import { tip } from '@/primevue/tip.js'
import { skeletonRows } from '@/components/ui/skeletonRows.js'
import { api } from '@/api/index.js'
import { useToast } from '@/components/ui/useToast.js'
import { fmtDT } from '@/utils/format.js'
import { t } from '@/i18n/index.js'
import { refreshCounters } from '@/stores/app.js'

const route = useRoute()
const router = useRouter()
const toast = useToast()

const kind = ref(['page', 'item'].includes(route.query.kind) ? route.query.kind : '')
const key = String(route.query.key || '')
const rows = ref([])
const loading = ref(true)
const error = ref('')
const busy = ref(0)

const back = computed(() => (key && kind.value === 'item' ? { to: '/collections/' + key, label: t('ui.trash_to_list') } : { to: '/pages', label: t('ui.trash_pages') }))
const countText = computed(() => t('ui.trash_count', { count: rows.value.length }))

async function load() {
  loading.value = true
  error.value = ''
  try {
    rows.value = (await api.history.trash({ kind: kind.value, key })).items
  } catch (e) {
    error.value = e.message || t('ui.trash_load_failed')
  } finally {
    loading.value = false
  }
}
onMounted(load)

const KINDS = computed(() => [{ value: 'all', label: t('ui.trash_all') }, { value: 'page', label: t('ui.trash_pages') }, { value: 'item', label: t('ui.trash_items') }])
// SelectButton clears the choice when the chosen button is pressed again and announces the same pick twice: nothing changes then
function setKind(v) {
  const k = v === 'all' ? '' : v
  if (v == null || k === kind.value) return
  kind.value = k
  load()
}
const goal = (r) => (r.kind === 'page' ? `/pages/${r.resourceId}` : `/collections/${r.key}/${r.resourceId}`)

async function restore(r) {
  if (busy.value) return
  busy.value = r.id
  try {
    await api.history.restore(r.id)
    refreshCounters()
    toast.show(t('ui.trash_restored', { title: r.title || t('ui.trash_untitled') }))
    router.push(goal(r))
  } catch (e) {
    toast.error(e.message || t('ui.trash_restore_failed'))
  } finally {
    busy.value = 0
  }
}
</script>

<template>
  <div class="page">
    <div class="page-h">
      <div>
        <router-link class="back" :to="back.to"><Icon name="chevL" size="s14" />{{ back.label }}</router-link>
        <h1>{{ t('ui.trash_title') }}</h1>
        <p class="sub">{{ t('ui.trash_sub') }}</p>
      </div>
    </div>

    <Card class="tr-card">
      <template #content>
        <div v-if="!key" class="tr-bar">
          <SelectButton :model-value="kind || 'all'" :options="KINDS" option-label="label" option-value="value" :allow-empty="false" :aria-label="t('ui.trash_show')" @update:model-value="setKind" />
          <span class="grow num" aria-live="polite">{{ loading || error ? '' : countText }}</span>
        </div>

        <div v-if="loading" class="tr-pad" aria-busy="true"><div class="itk-sk" aria-busy="true" :aria-label="t('ui.loading')"><Skeleton v-for="r in skeletonRows(6)" :key="r.key" :width="r.width" :height="r.height" /></div></div>
        <div v-else-if="error" class="tr-pad"><Message severity="error" :closable="false">{{ error }} <Button size="small" variant="outlined" severity="secondary" :label="t('ui.retry')" @click="load" /></Message></div>
        <AdaptiveTable v-else-if="rows.length" :value="rows" data-key="id" :aria-label="t('ui.trash_table')">
          <Column :header="t('ui.trash_col_name')">
            <template #body="{ data: r }">
              <b>{{ r.title || t('ui.trash_untitled') }}</b>
              <Tag v-if="r.wasLive" class="tag-draft tr-chip" severity="secondary" :value="t('ui.trash_was_live')" v-tooltip.top="tip(t('ui.trash_was_live_hint'))" />
            </template>
          </Column>
          <Column :header="t('ui.trash_col_kind')" body-class="nw"><template #body="{ data: r }">{{ t(r.kind === 'page' ? 'ui.trash_kind_page' : 'ui.trash_kind_item') }} · {{ r.keyTitle }}</template></Column>
          <Column :header="t('ui.trash_col_by')" body-class="nw"><template #body="{ data: r }">{{ r.userName || t('ui.system') }}</template></Column>
          <Column :header="t('ui.trash_col_when')" body-class="nw num"><template #body="{ data: r }">{{ fmtDT(r.deletedAt) }}</template></Column>
          <Column header-class="tr-act" body-class="nw tr-act"><template #body="{ data: r }"><span v-if="r.canRestore" v-tooltip.top="tip(r.restorable ? '' : t('ui.trash_not_restorable'))" class="tr-btn"><Button size="small" variant="outlined" severity="secondary" :loading="busy === r.id" :disabled="!r.restorable" :label="t('ui.trash_restore')" @click="restore(r)"><template #icon><Icon name="undo" size="s14" /></template></Button></span></template></Column>
          <template #card="{ data: r }">
            <div class="tr-c">
              <div class="tr-c-t"><b>{{ r.title || t('ui.trash_untitled') }}</b><Tag v-if="r.wasLive" class="tag-draft tr-chip" severity="secondary" :value="t('ui.trash_was_live')" /></div>
              <div class="tr-c-s">{{ t(r.kind === 'page' ? 'ui.trash_kind_page' : 'ui.trash_kind_item') }} · {{ r.keyTitle }}</div>
              <div class="tr-c-s"><span>{{ t('ui.trash_by_label') }}: {{ r.userName || t('ui.system') }}</span> · <span class="num">{{ fmtDT(r.deletedAt) }}</span></div>
              <span v-if="r.canRestore" class="tr-c-a"><Button size="small" variant="outlined" severity="secondary" :loading="busy === r.id" :disabled="!r.restorable" :label="t('ui.trash_restore')" @click="restore(r)"><template #icon><Icon name="undo" size="s14" /></template></Button></span>
              <p v-if="r.canRestore && !r.restorable" class="tr-c-s">{{ t('ui.trash_not_restorable') }}</p>
            </div>
          </template>
        </AdaptiveTable>
        <EmptyState v-else icon="trash" :title="t('ui.trash_empty_title')" :text="t('ui.trash_empty_text')" />
      </template>
    </Card>
  </div>
</template>

<style scoped>
.back { display: inline-flex; align-items: center; gap: 4px; margin: 0 0 6px -2px; font-size: var(--t-sm); font-weight: 600; color: var(--brand-text); text-decoration: none; }
.back:hover { color: var(--brand-text-d); text-decoration: underline; text-underline-offset: .2em; }
.tr-pad { padding: 14px; }
.tr-chip { margin-left: 8px; }
.tr-card :deep(.tr-act) { text-align: right; }
.tr-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; padding: 10px 12px; border-bottom: 1px solid var(--hair-2); }
.tr-bar .grow { flex: 1; text-align: right; color: var(--ink-2); font-size: var(--t-sm); }
.tr-card :deep(.p-card-body) { padding: 0; }
.tr-c { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 2px 8px; align-items: center; }
.tr-c-t { grid-column: 1; display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.tr-c-s { grid-column: 1; margin: 0; font-size: var(--t-sm); color: var(--ink-2); }
.tr-c-a { grid-column: 2; grid-row: 1 / span 3; }
.tr-bar :deep(.p-selectbutton) { max-width: 100%; }
@media (max-width: 767px) { .tr-bar :deep(.p-selectbutton) { width: 100%; display: flex; } .tr-bar :deep(.p-togglebutton) { flex: 1; } }
</style>
