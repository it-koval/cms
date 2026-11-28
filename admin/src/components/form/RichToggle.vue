<script setup>
// A toggle of the editor's toolbar: ToggleButton of PrimeVue that always shows what the EDITOR says.
// ToggleButton flips its own copy of the state on a click and re-reads the prop only when the prop CHANGES, so a command that leaves the state as it was
// (the paragraph button on a paragraph, the link button with the caret in a link) would leave the button pressed or released wrongly. The local copy below is
// set to what ToggleButton now shows, and one tick after the command it is set back to what the editor says: that is a change of the prop whenever the two differ.
//   <RichToggle :pressed="on('bold')" :aria-label="…" @mousedown.prevent @press="…"><Icon name="bold" /></RichToggle>      icon: the slot
//   <RichToggle :pressed="…" label="H2" :aria-label="…" @press="…" />                                                    text: the label
import { nextTick, ref, watch } from 'vue'
import ToggleButton from 'primevue/togglebutton'

const props = defineProps({ pressed: { type: Boolean, default: false }, label: { type: String, default: '' } })
const emit = defineEmits(['press'])
const local = ref(props.pressed)
watch(() => props.pressed, (v) => { local.value = v })
async function onChange(v) {
  local.value = v
  emit('press')
  await nextTick()
  local.value = props.pressed
}
</script>

<template>
  <ToggleButton class="rt-tgl" :model-value="local" :on-label="label" :off-label="label" size="small" @update:model-value="onChange">
    <template v-if="$slots.default" #default><slot /></template>
  </ToggleButton>
</template>
