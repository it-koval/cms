<script setup>
// The menu of actions of a row, a card or a toolbar (SPEC 4.4.3, 7.2): a PrimeVue Menu popup from 768 px, a bottom sheet (Drawer) with the Menu inside on a phone.
//   <Button icon="pi pi-ellipsis-h" :aria-label="..." @click="menu.toggle($event)" />
//   <ActionMenu ref="menu" :label="..." :model="[{ label: 'Дублировать', icon: 'copy', command }, { separator: true }, { label: 'Удалить', icon: 'trash', class: 'itk-danger', command }]" />
// `model`: MenuItem[] (label, command, disabled, separator, class; `icon` is the NAME of an Icon, drawn through the itemicon slot). `label`: aria-label of the menu.
// Methods: toggle(event), hide(). Events: show, hide. Choosing an item calls its command and closes the menu; Escape closes it; the focus goes back to the button.
import { ref, watch } from 'vue'
import Menu from 'primevue/menu'
import Drawer from 'primevue/drawer'
import Icon from './Icon.vue'
import { vp } from '@/utils/viewport.js'
import { useLayer } from './overlayStack.js'

const props = defineProps({ model: { type: Array, default: () => [] }, label: { type: String, default: '' } })
const emit = defineEmits(['show', 'hide'])
const menuRef = ref(null)
const open = ref(false)
// the sheet branch unmounts when the phone turns to a wider landscape: an open sheet must not reopen by itself on the way back
watch(() => vp.phone, () => { open.value = false })

// The layer sits on the outer overlay of the branch: the inline Menu of a phone emits no show/hide, so there the Drawer is the layer and its `close` closes it;
// from 768 px the Menu popup is (the coordinator runs in the capture phase, before the keydown of the Menu list).
const layer = useLayer({
  close: () => { if (vp.phone) open.value = false; else menuRef.value?.hide() },
  scrollLock: () => vp.phone, // only the phone sheet (a Drawer) blocks the page scroll
  initial: () => '.p-menu-list', // the Menu popup focuses its list before `show`; on a phone nothing would be focused otherwise
})

// the inline Menu does not close itself: every command is followed by closing the sheet
const phoneModel = () => props.model.map((item) => (item.command ? { ...item, command: (event) => { item.command(event); open.value = false } } : item))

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
  <Drawer
    v-if="vp.phone" v-model:visible="open" v-bind="layer.bind" position="bottom" class="itk-sheet itk-action-sheet" :aria-label="label || undefined"
    :show-close-icon="false" :close-on-escape="false" :block-scroll="true" modal dismissable @show="emit('show')" @hide="emit('hide')"
  >
    <Menu :model="phoneModel()" :aria-label="label || undefined">
      <template #itemicon="{ item }"><Icon v-if="item.icon" :name="item.icon" /></template>
    </Menu>
  </Drawer>
  <Menu v-else ref="menuRef" v-bind="layer.bind" popup append-to="body" :model="model" :aria-label="label || undefined" @show="emit('show')" @hide="emit('hide')">
    <template #itemicon="{ item }"><Icon v-if="item.icon" :name="item.icon" /></template>
  </Menu>
</template>
