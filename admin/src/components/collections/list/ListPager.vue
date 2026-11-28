<script setup>
// Pages under a list: «1–50 из 120», the page numbers (the first, the last and the neighbours of the current one), «Назад / Вперёд» and the page size.
// v-model:page, v-model:per-page. A Paginator of PrimeVue with the #container slot (SPEC 13.3 I13): the Paginator is the frame (always shown, the cursor rules need our own buttons), the callbacks of its pages are not used. Nothing is drawn when everything fits on one page and the size cannot be reduced below the total.
import { computed } from 'vue'
import { t } from '@/i18n/index.js'
import Button from 'primevue/button'
import Paginator from 'primevue/paginator'
import Select from 'primevue/select'
import Icon from '@/components/ui/Icon.vue'
import { nf } from '@/utils/format.js'
import { vp } from '@/utils/viewport.js'

const props = defineProps({
  page: { type: Number, required: true },
  perPage: { type: Number, required: true },
  total: { type: Number, required: true },
  sizes: { type: Array, default: () => [25, 50, 100, 200] },
  cursors: { type: Object, default: null },
  busy: { type: Boolean, default: false },
})
const emit = defineEmits(['update:page', 'update:perPage'])

const pages = computed(() => Math.max(props.cursors ? props.page + Number(!!props.cursors.nextCursor) : 1, Math.ceil(props.total / props.perPage)))
const previous = computed(() => props.page > 1 && (!props.cursors || !!props.cursors.previousCursor))
const next = computed(() => props.cursors ? !!props.cursors.nextCursor : props.page < pages.value)
const from = computed(() => Math.min(props.total, (props.page - 1) * props.perPage + 1))
const to = computed(() => Math.min(props.total, props.page * props.perPage))
const allSizes = computed(() => [...new Set([...props.sizes, props.perPage])].sort((a, b) => a - b))
// 1 … 4 5 [6] 7 8 … 20
const numbers = computed(() => {
  const out = []
  const last = pages.value
  const near = [...new Set([1, last, props.page - 1, props.page, props.page + 1])].filter((n) => n >= 1 && n <= last).sort((a, b) => a - b)
  let prev = 0
  for (const n of near) {
    if (n - prev > 1) out.push('…')
    out.push(n)
    prev = n
  }
  return out
})
// Select also fires for the option that is already chosen: the same size must not reset the list to page one
const setSize = (v) => { if (v != null && Number(v) !== props.perPage) emit('update:perPage', Number(v)) }
const go = (n) => { if (!props.busy && n >= 1 && n <= pages.value && n !== props.page) emit('update:page', n) }
</script>

<template>
  <Paginator
    v-if="total > Math.min(...allSizes) || previous || next" class="lp" :first="(page - 1) * perPage" :rows="perPage" :total-records="pages * perPage" :always-show="true"
    :pt="{ paginatorContainer: { 'aria-label': t('collections.lp_nav') } }"
  >
    <template #container>
      <span class="lp-n num" role="status" aria-live="polite">{{ t('collections.lp_range', { from: nf(from), to: nf(to), total: nf(total) }) }}</span>
      <nav v-if="pages > 1" class="lp-nav" :aria-label="t('collections.lp_nav')">
        <Button variant="text" severity="secondary" size="small" :aria-label="t('collections.lp_prev')" :disabled="busy || !previous" @click="go(page - 1)"><template #icon><Icon name="chevL" size="s16" /></template></Button>
        <span v-if="vp.phone" class="lp-cur num">{{ t('collections.lp_page_of', { page, pages }) }}</span>
        <template v-for="(n, i) in (vp.phone ? [] : numbers)" :key="i">
          <span v-if="n === '…'" class="lp-gap" aria-hidden="true">…</span>
          <Button
            v-else :class="['lp-b', { on: n === page }]" variant="text" :severity="n === page ? undefined : 'secondary'" size="small" :label="String(n)"
            :disabled="busy || (n === page + 1 && !next) || (n === page - 1 && !previous)" :aria-current="n === page ? 'page' : undefined" :aria-label="t('collections.lp_page', { page: n })" @click="go(n)"
          />
        </template>
        <Button variant="text" severity="secondary" size="small" :aria-label="t('collections.lp_next')" :disabled="busy || !next" @click="go(page + 1)"><template #icon><Icon name="chevR" size="s16" /></template></Button>
      </nav>
      <div class="lp-s">
        <span aria-hidden="true">{{ t('collections.lp_per_page') }}</span>
        <Select :model-value="perPage" :options="allSizes" :disabled="busy" :aria-label="t('collections.lp_per_page')" @update:model-value="setSize" />
      </div>
    </template>
  </Paginator>
</template>

<style scoped>
.lp { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 10px 12px; border-top: 1px solid var(--hair); background: var(--sheet-2); border-radius: 0 0 var(--r-lg) var(--r-lg); }
.lp-n { color: var(--ink-2); font-size: var(--t-sm); flex: 1 1 100%; }
.lp-nav { display: flex; align-items: center; gap: 2px; flex: 1 1 100%; justify-content: space-between; }
.lp-cur { font-size: var(--t-sm); color: var(--ink-2); }
.lp-b { min-width: 28px; padding: 0 6px; font-variant-numeric: tabular-nums; }
.lp-b.on { background: var(--cy); color: var(--brand-ink); }
.lp-gap { padding: 0 4px; color: var(--ink-3); }
.lp-s { display: inline-flex; align-items: center; gap: 8px; font-size: var(--t-sm); color: var(--ink-2); flex: 1 1 100%; justify-content: space-between; }
.lp-s .p-select { min-width: 96px; }
@media (min-width: 768px) {
  .lp { gap: 14px; padding: 10px 14px; }
  .lp-n { flex: 0 1 auto; margin-right: auto; }
  .lp-nav, .lp-s { flex: 0 1 auto; justify-content: flex-start; }
  .lp-s .p-select { min-width: 70px; }
}
</style>
