<script setup>
// A note, not data: explains where a thing is edited. field = { label, text, link: '/route', linkText }
import Message from 'primevue/message'
import Icon from '@/components/ui/Icon.vue'
import { NOTE_PT } from '../notePt.js'
defineOptions({ inheritAttrs: false })
defineProps({ field: { type: Object, required: true }, path: { type: String, default: '' } })
</script>

<template>
  <div class="field" :data-field-path="path">
    <div class="lbl"><span>{{ field.label }}</span></div>
    <Message severity="secondary" variant="outlined" size="small" :closable="false" :pt="NOTE_PT">
      <template #icon><Icon name="info" size="s16" /></template>
      <span>{{ field.text }} <router-link v-if="field.link" :to="field.link">{{ field.linkText }}</router-link></span>
    </Message>
  </div>
</template>
