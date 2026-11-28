<script setup>
// The state of a page row, in a list or on a phone card: one language chip per language on a multilingual site (LangChips: each is a link to that version) or the Tags of a single-language site
// («Опубликована», «Черновик», «N правок», «Нет перевода»); a version that waits for publication adds «Ждёт публикации».
//   <PageStatus :page="row" :to="pageHref(row)" :multi="multi" />
import { computed } from 'vue'
import Tag from 'primevue/tag'
import LangChips from './LangChips.vue'
import { tip } from '@/primevue/tip.js'
import { t } from '@/i18n/index.js'

const props = defineProps({ page: { type: Object, required: true }, to: { type: String, required: true }, multi: { type: Boolean, default: false } })
const awaiting = computed(() => (props.multi ? Object.values(props.page.locales).some((v) => v && v.awaiting) : !!props.page.awaiting))
</script>

<template>
  <div v-if="multi" class="chips lc-chips"><LangChips :page="page" :to="to" /><Tag v-if="awaiting" severity="warn" :value="t('pages.awaiting')" /></div>
  <div v-else class="chips">
    <Tag v-if="page.status === 'missing'" v-tooltip.top="tip(t('pages.missing_title'))" severity="secondary" :value="t('pages.no_translation')" />
    <Tag v-else-if="page.status === 'draft'" severity="secondary" class="tag-draft" :value="t('pages.draft')"><template #icon><span class="dot" aria-hidden="true" /></template></Tag>
    <template v-else>
      <Tag severity="success" :value="t('pages.status_published')"><template #icon><span class="dot" aria-hidden="true" /></template></Tag>
      <Tag v-if="page.changed" v-tooltip.top="tip(t('pages.unpublished_changes'))" severity="secondary" class="tag-draft" :value="t('pages.changes', { count: page.changes })" />
    </template>
    <Tag v-if="awaiting" severity="warn" :value="t('pages.awaiting')" />
  </div>
</template>

<style scoped>
.lc-chips { gap: 4px; flex-direction: column; align-items: flex-start; }
@media (min-width: 1400px) { .lc-chips { flex-direction: row; flex-wrap: wrap; } }
@media (max-width: 767px) { .lc-chips { flex-direction: row; flex-wrap: wrap; } }
</style>
