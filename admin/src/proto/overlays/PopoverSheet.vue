<script setup>
// Draft of ui/PopoverSheet.vue (SPEC 4.4.3, I5, 7.2): a bottom sheet (Drawer) on a phone, an anchored Popover otherwise.
import { ref } from 'vue'
import Popover from 'primevue/popover'
import Drawer from 'primevue/drawer'
import { vp } from '@/utils/viewport.js'
import { useLayer } from './overlayStack.js'

defineOptions({ inheritAttrs: false })
const props = defineProps({ header: { type: String, default: '' }, initial: { type: String, default: '' } })
const emit = defineEmits(['show', 'hide'])
const popRef = ref(null)
const open = ref(false)

const layer = useLayer({
  close: () => { if (vp.phone) open.value = false; else popRef.value?.hide() },
  scrollLock: () => vp.phone, // only the phone sheet (Drawer) blocks scroll
  initial: () => props.initial,
})

function toggle(event, target) {
  layer.remember(event?.currentTarget)
  if (vp.phone) open.value = !open.value
  else popRef.value?.toggle(event, target)
}
function show(event, target) {
  layer.remember(event?.currentTarget)
  if (vp.phone) open.value = true
  else popRef.value?.show(event, target)
}
function hide() {
  if (vp.phone) open.value = false
  else popRef.value?.hide()
}
defineExpose({ toggle, show, hide })
</script>

<template>
  <Drawer v-if="vp.phone" v-model:visible="open" v-bind="{ ...$attrs, ...layer.bind }" position="bottom" class="itk-sheet" :header="header" :close-on-escape="false" :block-scroll="true" modal dismissable @show="emit('show')" @hide="emit('hide')">
    <slot />
  </Drawer>
  <Popover v-else ref="popRef" v-bind="{ ...$attrs, ...layer.bind }" append-to="body" :close-on-escape="false" @show="emit('show')" @hide="emit('hide')">
    <slot />
  </Popover>
</template>
