<script setup>
// SPEC 3.5: the theme preview. The container takes the DRAFT variables (as .th-prev does in ThemePanel); components with `dt` must follow them,
// the control Button without `dt` must keep the saved theme (the reason `dt` exists).
import { computed } from 'vue'
import Badge from 'primevue/badge'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import Tag from 'primevue/tag'
import { previewTokens } from './previewTokens.js'
import { themeVars } from './siteTheme.js'

const props = defineProps({ draft: { type: Object, required: true } })
const vars = computed(() => themeVars(props.draft))
const dt = previewTokens()
</script>

<template>
  <div class="th-prev" data-th="prev" :style="vars" aria-hidden="true" inert>
    <Button label="Primary" :dt="dt.button.primary" data-prev="btn-primary" />
    <Button label="Secondary" severity="secondary" outlined :dt="dt.button.secondary" data-prev="btn-secondary" />
    <Button label="Text" text :dt="dt.button.text" data-prev="btn-text" />
    <Button label="No dt (control)" data-prev="btn-control" />
    <Tag value="New" :dt="dt.tag.primary" data-prev="tag-primary" />
    <Tag value="Draft" severity="secondary" :dt="dt.tag.secondary" />
    <Badge value="3" :dt="dt.badge" data-prev="badge" />
    <InputText model-value="Field" readonly :dt="dt.inputtext" data-prev="input" tabindex="-1" />
    <Message severity="info" :closable="false" :dt="dt.message" data-prev="msg-info">Info</Message>
  </div>
</template>

<style scoped>
.th-prev { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding: 12px; background: var(--sheet); border: 1px solid var(--hair); border-radius: var(--r-lg); }
</style>
