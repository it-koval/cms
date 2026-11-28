<script setup>
// Настройки → «Шаблоны» (read-only): every template of the site with its sentence, whether it is common to all sites or only this one, where it may stand, its own fields and
// how many pages use it (a link to the list of pages filtered by the template). Templates are added by the developers of the site, not in the admin.
import { computed, onMounted, ref } from 'vue'
import { api } from '@/api/index.js'
import { app } from '@/stores/app.js'
import Card from 'primevue/card'
import Message from 'primevue/message'
import Tag from 'primevue/tag'
import Icon from '@/components/ui/Icon.vue'
import PanelLoading from './PanelLoading.vue'
import { STATUS_PT } from './messagePt.js'
import { placementText, templateFields, templatesFor } from '@/schema/templates.js'
import { t } from '@/i18n/index.js'

const counts = ref(null) // { [templateKey]: pages }
const failed = ref('')

onMounted(async () => {
  try {
    const rows = await api.pages.list({ locale: app.locale })
    counts.value = rows.reduce((m, p) => ({ ...m, [p.template]: (m[p.template] || 0) + 1 }), {})
  } catch (e) {
    failed.value = e.message || t('settings.templates_count_failed')
    counts.value = {}
  }
})

const all = computed(() => templatesFor()) // the common templates first, then the ones of this site
const fieldsOf = (t) => templateFields(t.key).map((f) => f.label)
const listingOf = (t) => (t.listing ? t.listing.label : '')
</script>
<template>
  <div>
    <Message class="tp-note" severity="info" :closable="false" :pt="STATUS_PT">
      <template #icon><Icon name="info" size="s16" /></template>
      {{ t('settings.templates_note') }}
    </Message>
    <PanelLoading v-if="!counts" :rows="5" />
    <template v-else>
      <section>
        <Card v-for="tpl in all" :key="tpl.key" class="st-card tp-card" role="article">
          <template #title>
            <h3 class="tp-h">
              <span class="tp-n">{{ tpl.name }}</span>
              <Tag :severity="tpl.core ? 'info' : 'secondary'" :value="tpl.core ? t('settings.templates_core') : t('settings.templates_own')" />
              <router-link v-if="counts[tpl.key]" class="tp-cnt" :to="{ path: '/pages', query: { template: tpl.key } }" :aria-label="t('settings.templates_pages_aria', { name: tpl.name, pages: counts[tpl.key] })">{{ t('settings.templates_pages', { count: counts[tpl.key] }) }}<Icon name="chevR" size="s14" /></router-link>
              <span v-else class="tp-cnt none">{{ t('settings.templates_no_pages') }}</span>
            </h3>
          </template>
          <template #subtitle>{{ tpl.about }}</template>
          <template #content>
            <dl class="tp-dl">
              <dt>{{ t('settings.templates_where') }}</dt><dd>{{ placementText(tpl) }}</dd>
              <dt>{{ t('settings.templates_fields') }}</dt>
              <dd>
                <span v-if="fieldsOf(tpl).length" class="tp-fs"><Tag v-for="f in fieldsOf(tpl)" :key="f" severity="secondary" :value="f" /></span>
                <span v-else class="muted">{{ t('settings.templates_no_fields') }}</span>
              </dd>
              <template v-if="listingOf(tpl)"><dt>{{ t('settings.templates_auto') }}</dt><dd>{{ listingOf(tpl) }}<span class="muted"> — {{ t('settings.templates_auto_note') }}</span></dd></template>
              <template v-if="tpl.sections === false"><dt>{{ t('settings.templates_sections') }}</dt><dd>{{ t('settings.templates_no_sections') }}</dd></template>
            </dl>
          </template>
        </Card>
      </section>
      <Message v-if="failed" class="tp-note" severity="warn" :closable="false" :pt="STATUS_PT">
        <template #icon><Icon name="alert" size="s16" /></template>
        {{ failed }}
      </Message>
    </template>
  </div>
</template>

<style scoped>
.tp-note{margin-bottom:12px;max-width:68ch}
.tp-card{margin-bottom:10px}
.tp-h{display:flex;align-items:center;flex-wrap:wrap;gap:4px 10px;font-size:var(--t-md);font-weight:650;margin:0}
/* phone: wrapped lines of the heading touch (responsive.css, layer itk-admin); this scoped `gap` is outside any layer and would win, so the override is repeated */
@media (max-width:767px){.tp-h{row-gap:0}}
.tp-cnt{margin-left:auto;display:inline-flex;align-items:center;gap:2px;font-size:var(--t-sm);font-weight:600;color:var(--brand-text);text-decoration:none;white-space:nowrap}
.tp-cnt:hover{color:var(--brand-text-d);text-decoration:underline;text-underline-offset:.2em}
.tp-cnt.none{color:var(--ink-3);font-weight:500}
.tp-dl{display:grid;grid-template-columns:150px 1fr;gap:7px 16px;margin:6px 0 4px;font-size:var(--t-sm);line-height:1.45}
.tp-dl dt{color:var(--ink-2)}
.tp-dl dd{margin:0}
.tp-fs{display:flex;flex-wrap:wrap;gap:5px}
@media (max-width:767px){.tp-dl{grid-template-columns:1fr;gap:2px 0}.tp-dl dd{margin-bottom:8px}}
</style>
