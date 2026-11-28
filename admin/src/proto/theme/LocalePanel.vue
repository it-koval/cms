<script setup>
// P6: switch the PrimeVue language live (the admin itself reloads on a language change; here it only saves a click).
// Shows the strings that came from primelocale kk and where {0} and {page} are filled in.
import { ref } from 'vue'
import DatePicker from 'primevue/datepicker'
import MultiSelect from 'primevue/multiselect'
import Paginator from 'primevue/paginator'
import { usePrimeVue } from 'primevue/config'
import { primeLocale } from './primeLocale.js'

const prime = usePrimeVue()
const code = ref('kk')
const picked = ref([1, 2, 3])
const date = ref(new Date(2026, 10, 5))
const options = [1, 2, 3, 4].map((n) => ({ label: `Item ${n}`, value: n }))

async function use(next) {
  code.value = next
  Object.assign(prime.config.locale, await primeLocale(next)) // the config is reactive: open components redraw
}
use('kk')
</script>

<template>
  <div class="lp">
    <div class="lp-row">
      <label v-for="c in ['en', 'ru', 'kk']" :key="c"><input type="radio" name="lp" :checked="code === c" @change="use(c)"> {{ c }}</label>
    </div>
    <p class="muted">selectionMessage: <code data-th="sel-msg">{{ prime.config.locale.selectionMessage }}</code></p>
    <p class="muted">aria.pageLabel: <code data-th="page-msg">{{ prime.config.locale.aria.pageLabel }}</code></p>
    <MultiSelect v-model="picked" :options="options" option-label="label" option-value="value" :max-selected-labels="1" data-th="multi" aria-label="Multi" />
    <Paginator :rows="10" :total-records="35" data-th="pager" />
    <DatePicker v-model="date" inline data-th="date" />
  </div>
</template>

<style scoped>
.lp { display: flex; flex-direction: column; gap: 8px; align-items: flex-start; }
.lp-row { display: flex; gap: 12px; }
</style>
