<script setup>
// <Icon name="plus" size="s14" />  — sizes: '' (18px box), 's14', 's16', 's20'. Color = currentColor. An unknown name falls back to the document icon.
// SPEC 13.2: a PrimeIcons glyph (<i class="pi pi-…">) for every name that has one in icons.js, our own SVG for the few that do not. The class `ic` stays on both: the screens' CSS addresses `.ic`.
import { computed } from 'vue'
import { ICONS } from './icons.js'
const props = defineProps({ name: { type: String, required: true }, size: { type: String, default: '' } })
const icon = computed(() => ICONS[props.name] || ICONS.doc) // a name the admin does not know (a site's own icon word) still draws something
</script>

<template>
  <svg v-if="icon.svg" :class="['ic', size]" viewBox="0 0 24 24" aria-hidden="true"><path :d="icon.svg" /></svg>
  <i v-else :class="['ic', 'pi', icon.pi, size]" aria-hidden="true" />
</template>
