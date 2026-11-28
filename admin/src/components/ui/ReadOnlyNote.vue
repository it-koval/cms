<script setup>
// A calm line above a screen the role may look at but not change: <ReadOnlyNote text="…" /> (default text from `what`: «Только просмотр: у вашей роли нет права править страницы…»).
// The editable area is wrapped in <div :class="{ 'ro-zone': ro }" :inert="ro">: inert = nothing can be clicked or typed, .ro-zone hides the action buttons.
import Message from 'primevue/message'
import Icon from './Icon.vue'
import { NOTE_PT } from '@/components/form/notePt.js'
import { t } from '@/i18n/index.js'
import './readOnly.css'

defineProps({ what: { type: String, default: '' }, text: { type: String, default: '' } })
</script>

<template>
  <Message class="ro-note" severity="secondary" size="small" :closable="false" :pt="NOTE_PT">
    <template #icon><Icon name="eye" size="s16" /></template>
    {{ text || t('ui.readonly_note', { what }) }}
  </Message>
</template>
