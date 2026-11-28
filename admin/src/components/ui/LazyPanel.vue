<script setup>
// A section that loads its component on demand (a lazy chunk, SPEC 13.7). A chunk that did not arrive gives a message and «Повторить» inside the section, not an empty hole;
// the button asks for the chunk again, without a reload of the page.
import { onMounted, ref, shallowRef } from 'vue'
import Button from 'primevue/button'
import Message from 'primevue/message'
import { t } from '@/i18n/index.js'

const props = defineProps({ loader: { type: Function, required: true } })
const comp = shallowRef(null)
const failed = ref(false)
async function load() {
  failed.value = false
  try {
    const mod = await props.loader()
    comp.value = mod.default || mod
  } catch (e) {
    console.error(e)
    failed.value = true
  }
}
onMounted(load)
</script>

<template>
  <component :is="comp" v-if="comp" />
  <Message v-else-if="failed" severity="error" :closable="false" class="lazy-err" data-lazy-error>
    <p>{{ t('core.profile_load_failed') }}</p>
    <Button type="button" size="small" :label="t('core.retry')" data-action="retry" @click="load" />
  </Message>
</template>

<style>
.lazy-err .p-message-content{flex-direction:column;align-items:flex-start;gap:8px}
.lazy-err p{margin:0}
</style>
