<script setup>
// Runs the live checks (browserChecks.js) for every brand and radius and shows the result as text: a person or a browser tool reads the table.
import { ref } from 'vue'
import Button from 'primevue/button'
import { checkButtons, checkComponents, checkPreview, checkRadius, checkSizes, wait } from './browserChecks.js'
import { BRANDS } from './siteTheme.js'

const props = defineProps({ target: { type: Object, required: true }, apply: { type: Function, required: true }, fields: { type: Object, default: null } })
const rows = ref([])
const running = ref(false)
const done = ref(false)

// FieldMatrix exposes the Select instance and open()/close() of its Dialog
const parts = () => ({ selectRef: { value: props.fields.selectRef }, dialogOpen: () => props.fields.open(), dialogClose: () => props.fields.close() })

async function run() {
  running.value = true
  done.value = false
  // PrimeVue animates colors (0.2s transitions, a keyframe for the Dialog mask); a page in a background tab does not advance them, so the checks run without motion
  const still = document.createElement('style')
  still.textContent = '*,*::before,*::after{transition:none!important;animation:none!important}'
  document.head.appendChild(still)
  const out = []
  const root = props.target
  for (const [name, brand] of Object.entries(BRANDS)) {
    await props.apply({ brand, radius: 6 })
    await wait(450) // PrimeVue transitions colors for 0.2s
    out.push(...checkButtons(root, `${name} ${brand}`))
    out.push(...checkPreview(root, `${name} ${brand}`))
    if (props.fields) out.push(...(await checkComponents(root, `${name} ${brand}`, parts())))
  }
  for (const r of [0, 6, 16]) {
    await props.apply({ brand: BRANDS.default, radius: r })
    await wait(450)
    out.push(...checkRadius(root, `radius ${r}`, r))
  }
  await props.apply({ brand: BRANDS.default, radius: 6 })
  await wait(450)
  out.push(...checkSizes(root), ...checkSizes(root, '.th-fix'))
  still.remove()
  rows.value = out
  running.value = false
  done.value = true
}
const failed = () => rows.value.filter((r) => !r.ok)
const skipped = () => rows.value.filter((r) => r.skip).length
</script>

<template>
  <div class="cp">
    <Button label="Run all checks" :loading="running" data-th="run" @click="run" />
    <p v-if="done" data-th="summary" class="sum">{{ rows.length - failed().length }} of {{ rows.length }} checks pass, {{ failed().length }} fail, {{ skipped() }} skipped</p>
    <table v-if="done" class="ct" data-th="results">
      <thead><tr><th>OK</th><th>Group</th><th>Check</th><th>Theme / window</th><th>Expected</th><th>Actual</th></tr></thead>
      <tbody>
        <tr v-for="(r, i) in rows" :key="i" :class="r.ok ? 'ok' : 'bad'">
          <td>{{ r.skip ? 'skip' : r.ok ? 'yes' : 'NO' }}</td><td>{{ r.group }}</td><td>{{ r.id }}<span v-if="r.note" class="note"> ({{ r.note }})</span></td><td>{{ r.theme }}</td><td>{{ r.expected }}</td><td>{{ r.actual }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
.cp { display: flex; flex-direction: column; gap: 8px; align-items: flex-start; }
.sum { font-weight: 650; }
.ct { border-collapse: collapse; font-size: var(--t-xs); }
.ct th, .ct td { border-bottom: 1px solid var(--hair-2); padding: 2px 8px 2px 0; text-align: left; vertical-align: top; }
.ct .bad td { color: var(--red); font-weight: 650; }
.note { color: var(--ink-3); }
</style>
