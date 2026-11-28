<script setup>
// Draft of ui/ActionMenu.vue (SPEC 4.4.3, I11): Menu popup from 768 px, a bottom Drawer with an inline Menu on a phone.
import { ref } from 'vue'
import Menu from 'primevue/menu'
import Drawer from 'primevue/drawer'
import { vp } from '@/utils/viewport.js'
import { useLayer } from './overlayStack.js'

const props = defineProps({ model: { type: Array, default: () => [] }, label: { type: String, default: '' } })
const emit = defineEmits(['show', 'hide'])
const menuRef = ref(null)
const open = ref(false)

// the layer sits on the outer overlay of the branch: an inline Menu emits no show/hide
const layer = useLayer({
  close: () => { if (vp.phone) open.value = false; else menuRef.value?.hide() },
  scrollLock: () => vp.phone, // only the phone sheet (Drawer) blocks scroll
  initial: () => '.p-menu-list', // the Menu popup focuses its list before `show`; on a phone nothing would be focused otherwise
})

// the inline Menu does not close itself: every command is followed by closing the sheet
const phoneModel = () => props.model.map((item) => (item.command ? { ...item, command: (e) => { item.command(e); open.value = false } } : item))

function toggle(event) {
  layer.remember(event?.currentTarget)
  if (vp.phone) open.value = !open.value
  else menuRef.value?.toggle(event)
}
function hide() {
  if (vp.phone) open.value = false
  else menuRef.value?.hide()
}
defineExpose({ toggle, hide })
</script>

<template>
  <Drawer v-if="vp.phone" v-model:visible="open" v-bind="layer.bind" position="bottom" class="itk-sheet" :show-close-icon="false" :close-on-escape="false" :block-scroll="true" modal dismissable @show="emit('show')" @hide="emit('hide')">
    <Menu :model="phoneModel()" :aria-label="label" />
  </Drawer>
  <Menu v-else ref="menuRef" v-bind="layer.bind" popup append-to="body" :model="model" :aria-label="label" @show="emit('show')" @hide="emit('hide')" />
</template>
