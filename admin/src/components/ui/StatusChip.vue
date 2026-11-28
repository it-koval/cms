<script setup>
// <StatusChip status="published" />   statuses: published | draft | changed | new | delivered | pending | failed | warn
// A Tag of PrimeVue (rounded). draft / changed use the magenta «unpublished» colour (severity secondary + class tag-draft, prime.css); failed is the only red.
import { computed } from 'vue'
import Tag from 'primevue/tag'
import Icon from './Icon.vue'
import { t } from '@/i18n/index.js'

const props = defineProps({ status: { type: String, required: true }, label: { type: String, default: '' }, count: { type: Number, default: 0 } })
// status -> [severity, text, mark (a dot or the name of an Icon), extra class]
const MAP = {
  published: ['success', t('ui.status_published'), 'dot', ''],
  draft: ['secondary', t('ui.status_draft'), 'dot', 'tag-draft'],
  changed: ['secondary', t('ui.status_changed'), 'dot', 'tag-draft'],
  new: [undefined, t('ui.status_new'), '', ''],
  delivered: ['success', t('ui.status_delivered'), 'check', ''],
  pending: ['secondary', t('ui.status_pending'), '', ''],
  failed: ['danger', t('ui.status_failed'), 'warn', ''],
  warn: ['warn', '', '', ''],
}
const m = computed(() => MAP[props.status] || [undefined, props.status, '', ''])
const text = computed(() => (props.label || m.value[1]) + (props.count ? ` · ${props.count}` : ''))
</script>

<template>
  <Tag :value="text" :severity="m[0]" :class="m[3] || undefined" rounded>
    <template v-if="m[2]" #icon="slot">
      <span v-if="m[2] === 'dot'" :class="[slot.class, 'dot']" aria-hidden="true" />
      <Icon v-else :name="m[2]" size="s14" :class="slot.class" />
    </template>
  </Tag>
</template>
