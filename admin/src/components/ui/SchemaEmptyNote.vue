<script setup>
// Pages and the editor library already know whether the loaded schema has any section types.
import Message from 'primevue/message'
import Icon from './Icon.vue'
import { STATUS_PT } from '@/components/settings/messagePt.js'
import { t } from '@/i18n/index.js'
</script>

<template>
  <Message class="schema-empty-note" severity="info" size="small" :closable="false" :pt="STATUS_PT">
    <template #icon><Icon name="info" size="s16" /></template>
    <span><b>{{ t('ui.no_sections_lead') }}</b> {{ t('ui.no_sections_text') }}</span>
  </Message>
</template>
