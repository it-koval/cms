<script setup>
// SPEC 13.2: our icon names against PrimeIcons classes, old SVG next to the new font glyph.
import Icon from '@/components/ui/Icon.vue'
import { ICON_MAP } from './iconMap.js'

const rows = Object.entries(ICON_MAP).map(([name, v]) => ({ name, ...v }))
</script>

<template>
  <table class="ip" data-th="icons">
    <thead><tr><th>Name</th><th>SVG</th><th>PrimeIcons</th><th>Class / note</th></tr></thead>
    <tbody>
      <tr v-for="r in rows" :key="r.name" :class="{ miss: !r.pi }">
        <td><code>{{ r.name }}</code></td>
        <td><Icon :name="r.name" size="s20" /></td>
        <td><i v-if="r.pi" :class="['pi', r.pi]" aria-hidden="true" /><i v-else-if="r.approx && r.approx.startsWith('pi-') && !r.approx.includes(' ')" :class="['pi', r.approx]" aria-hidden="true" /></td>
        <td>{{ r.pi || `NO ANALOG${r.approx ? ' (nearest: ' + r.approx + ')' : ''}` }}</td>
      </tr>
    </tbody>
  </table>
</template>

<style scoped>
.ip { border-collapse: collapse; font-size: var(--t-sm); }
.ip th, .ip td { border-bottom: 1px solid var(--hair-2); padding: 3px 10px 3px 0; text-align: left; }
.ip .pi { font-size: 1.25rem; }
.ip .miss td:last-child { color: var(--red); }
</style>
