<script setup>
// Route component of #/__proto: installs PrimeVue on the running app (once), then renders the child route inside it.
// The main admin never installs PrimeVue; only this dev route does, so nothing else changes.
import { getCurrentInstance, ref } from 'vue'
import { installProto } from './installProto.js'

const ready = ref(false)
installProto(getCurrentInstance().appContext.app).then(() => { ready.value = true })
</script>

<template>
  <div v-if="ready" class="proto-shell">
    <nav class="proto-nav"><router-link to="/__proto">Prototypes</router-link></nav>
    <router-view />
  </div>
</template>

<style scoped>
.proto-shell { padding: 12px; }
.proto-nav { margin-bottom: 8px; }
</style>
