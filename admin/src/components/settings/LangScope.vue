<script setup>
// The line above a settings tab that says which language the tab is about (only on a site with 2+ languages; a one-language site never shows it).
//   mode 'shared' — nothing here depends on the language («Одно для всех языков»);
//   mode 'lang'   — the texts / menus of the content language app.locale; the select is the same switch as the one in the rail: the Settings screen
//                   asks before it drops unsaved edits (useLocaleGuard in SettingsView), because the switch re-mounts the screen (see App.vue).
import { computed } from 'vue'
import { app, switchContentLocale } from '@/stores/app.js'
import { tag } from '@/utils/locales.js'
import Message from 'primevue/message'
import Tag from 'primevue/tag'
import Icon from '@/components/ui/Icon.vue'
import LanguageSelect from '@/components/ui/LanguageSelect.vue'
import { t } from '@/i18n/index.js'
import { SHARED_LABEL } from './langText.js'
import { STATUS_PT } from './messagePt.js'

const props = defineProps({
  mode: { type: String, default: 'shared' },
  title: { type: String, default: '' },
  text: { type: String, default: '' },
})
const heading = computed(() => props.title || SHARED_LABEL)
</script>
<template>
  <Message :class="['sc', mode]" :severity="mode === 'lang' ? 'info' : 'secondary'" :closable="false" :pt="STATUS_PT">
    <template #icon>
      <Tag v-if="mode === 'lang'" class="sc-ic" severity="secondary" :value="tag(app.locale)" aria-hidden="true" />
      <Icon v-else name="globe" size="s16" />
    </template>
    <div class="sc-row">
      <div class="sc-t">
        <b>{{ heading }}</b>
        <span v-if="text">{{ text }}</span>
      </div>
      <LanguageSelect v-if="mode === 'lang'" class="sc-sw" :model-value="app.locale" :languages="app.languages.list" :label="t('settings.content_language')" @update:model-value="switchContentLocale" />
    </div>
  </Message>
</template>

<style scoped>
.sc{margin-bottom:12px}
.sc-row{display:flex;align-items:center;flex-wrap:wrap;gap:8px;min-width:0}
.sc-t{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px;font-size:var(--t-sm);line-height:1.4}
.sc-t b{font-weight:620}
.sc-sw{flex:none;max-width:100%}
/* a phone: the language is in the top bar and the select below the text; the code tag is for wider screens */
.sc.lang :deep(.sc-ic){display:none}
@media (min-width:768px){
  .sc{margin-bottom:16px}
  .sc-row{flex-wrap:nowrap;gap:12px}
  .sc.lang :deep(.sc-ic){display:inline-flex}
}
</style>
