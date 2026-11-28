<script setup>
// A panel with a form or other free content, anchored to a button: a PrimeVue Popover from 768 px, a bottom sheet (Drawer) on a phone (SPEC 4.4.3, 7.2).
//   <button @click="sheet.toggle($event)">Опубликовать</button>
//   <PopoverSheet ref="sheet" header="Публикация" initial="[data-initial]" class="pub-pop" :style="{ width: '320px' }"> ... </PopoverSheet>
// Methods: toggle(event), show(event, target), hide(). Events: show, hide. `header`: the title of the sheet (a phone). `initial`: a selector of what gets the focus on opening.
// `class` and `style` of the caller land on the root of the overlay in both branches (the Popover or the Drawer): style the class in src/styles/prime.css, not scoped (the root is teleported to body).
// A touch tablet gets the anchored Popover too: only vp.phone switches to the sheet.
import { ref, watch } from 'vue'
import Popover from 'primevue/popover'
import Drawer from 'primevue/drawer'
import { vp } from '@/utils/viewport.js'
import { useLayer } from './overlayStack.js'

defineOptions({ inheritAttrs: false })
const props = defineProps({ header: { type: String, default: '' }, initial: { type: String, default: '' } })
const emit = defineEmits(['show', 'hide'])
const popRef = ref(null)
const open = ref(false)
// the sheet branch unmounts when the phone turns to a wider landscape: an open sheet must not reopen by itself on the way back
watch(() => vp.phone, () => { open.value = false })

const layer = useLayer({
  close: () => { if (vp.phone) open.value = false; else popRef.value?.hide() },
  scrollLock: () => vp.phone, // only the phone sheet (a Drawer) blocks the page scroll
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
  <Drawer
    v-if="vp.phone" v-model:visible="open" v-bind="{ ...$attrs, ...layer.bind }" position="bottom" class="itk-sheet" :header="header"
    :close-on-escape="false" :block-scroll="true" modal dismissable @show="emit('show')" @hide="emit('hide')"
  >
    <slot />
  </Drawer>
  <Popover v-else ref="popRef" v-bind="{ ...$attrs, ...layer.bind }" append-to="body" :close-on-escape="false" @show="emit('show')" @hide="emit('hide')">
    <slot />
  </Popover>
</template>
