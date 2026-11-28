<script setup>
import { watch } from 'vue'
import Button from 'primevue/button'
import Message from 'primevue/message'
import AppLayout from '@/layouts/AppLayout.vue'
import AppOverlays from '@/components/ui/AppOverlays.vue'
import PluginDialogHost from '@/components/ui/PluginDialogHost.vue'
import { app } from '@/stores/app.js'
import { refreshTitle } from '@/router/index.js'
import { t } from '@/i18n/index.js'

// Routes with meta.byLocale (pages, collections, settings: they work in the content language) are re-mounted when the content language changes.
const reload = () => window.location.reload()
const viewKey = (route) => (route.meta.byLocale ? app.locale : '')
// the browser tab title carries the site name
watch(() => app.siteInfo && app.siteInfo.name, () => refreshTitle())
</script>

<template>
  <Message v-if="app.error" severity="error" :closable="false" class="boot-err">
    <h1>{{ t('core.app_open_failed') }}</h1>
    <p>{{ app.error }}</p>
    <Button :label="t('core.retry')" @click="reload" />
  </Message>
  <router-view v-else v-slot="{ Component, route }">
    <AppLayout v-if="route.meta.layout === 'app'"><component :is="Component" :key="viewKey(route)" /></AppLayout>
    <component :is="Component" v-else :key="viewKey(route)" />
  </router-view>
  <AppOverlays />
  <PluginDialogHost v-if="!app.error" />
</template>

<style>
.boot-err{max-width:520px;margin:18vh auto 0}
.boot-err .p-message-content{flex-direction:column;align-items:flex-start;gap:12px}
.boot-err h1{font-size:var(--t-xl, 22px);margin:0}
.boot-err p{margin:0;color:var(--ink-2)}
</style>
