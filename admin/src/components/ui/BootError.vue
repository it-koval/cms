<script setup>
// The screen of a start that failed before the admin could be drawn (a lost chunk of the second-factor screen): the reason and «Повторить», the same look as the error of App.vue.
import Button from 'primevue/button'
import Message from 'primevue/message'
import { t } from '@/i18n/index.js'

defineProps({ message: { type: String, default: '' } })
const reload = () => window.location.reload()
</script>

<template>
  <Message severity="error" :closable="false" class="boot-err">
    <h1>{{ t('core.app_open_failed') }}</h1>
    <p v-if="message">{{ message }}</p>
    <Button :label="t('core.retry')" @click="reload" />
  </Message>
</template>
