<script setup>
import { computed, onBeforeUnmount, onMounted } from 'vue'
import { START_LOCATION, useRouter } from 'vue-router'
import { attachHost, detachHost, entries } from '@/plugins/dialogs.js'
import { app } from '@/stores/app.js'

const { currentRoute } = useRouter()
const ready = computed(() => entries().filter((entry) => entry.ready))
onMounted(() => attachHost(() => currentRoute.value === START_LOCATION ? null : currentRoute.value.fullPath, () => app.locale))
onBeforeUnmount(detachHost)
</script>

<template>
  <component :is="entry.frame" v-for="entry in ready" :key="entry.controls.formId" :entry="entry" />
</template>
