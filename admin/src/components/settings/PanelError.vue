<script setup>
// A panel that failed to load: the error and the «Повторить» button (a Message with a small button).
//   <PanelError :text="loadError" @retry="load" />
import Button from 'primevue/button'
import Message from 'primevue/message'
import Icon from '@/components/ui/Icon.vue'
import { t } from '@/i18n/index.js'

defineProps({ text: { type: String, required: true }, retryLabel: { type: String, default: '' } })
defineEmits(['retry'])
</script>

<template>
  <Message severity="error" class="st-err" :closable="false">
    <template #icon><Icon name="alert" size="s16" /></template>
    <span class="st-err-t">{{ text }}</span>
    <Button type="button" size="small" variant="outlined" severity="secondary" :label="retryLabel || t('settings.retry')" @click="$emit('retry')" />
  </Message>
</template>

<style scoped>
.st-err-t{margin-right:12px}
</style>
