<script setup>
// #/__proto/:group opens the page of one group from groups.js.
import { computed, defineAsyncComponent } from 'vue'
import { useRoute } from 'vue-router'
import { groups } from './groups.js'

const route = useRoute()
const group = computed(() => groups[route.params.group])
const page = computed(() => (group.value ? defineAsyncComponent(group.value.load) : null))
</script>

<template>
  <component :is="page" v-if="page" :key="route.params.group" />
  <p v-else>No such group.</p>
</template>
