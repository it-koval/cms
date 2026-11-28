<script setup>
// Every Button look of SPEC 4.1 in every state; data-case is what browserChecks.js reads.
import Button from 'primevue/button'

const variants = [
  { key: 'primary', label: 'Primary', props: {} },
  { key: 'secondary', label: 'Secondary', props: { severity: 'secondary', outlined: true } },
  { key: 'danger', label: 'Danger', props: { severity: 'danger' } },
  { key: 'text', label: 'Text', props: { text: true } },
  { key: 'link', label: 'Link', props: { link: true } },
  { key: 'outlined-primary', label: 'Outlined', props: { outlined: true } },
  { key: 'outlined-danger', label: 'Outlined danger', props: { severity: 'danger', outlined: true } },
  { key: 'text-secondary', label: 'Text secondary', props: { severity: 'secondary', text: true } },
  { key: 'text-danger', label: 'Text danger', props: { severity: 'danger', text: true } },
]
</script>

<template>
  <div class="bm">
    <div class="bm-row">
      <Button v-for="v in variants" :key="v.key" :label="v.label" :data-case="v.key" v-bind="v.props" />
    </div>
    <div class="bm-row">
      <Button v-for="v in variants" :key="v.key" :label="v.label" size="small" :data-case-sm="v.key" v-bind="v.props" />
    </div>
    <div class="bm-row">
      <Button v-for="v in variants" :key="v.key" :label="v.label" disabled v-bind="v.props" />
    </div>
    <div class="bm-row">
      <Button v-for="v in variants" :key="v.key" icon="pi pi-plus" :aria-label="v.label" v-bind="v.props" />
      <Button label="Loading" loading />
    </div>
  </div>
</template>

<style scoped>
.bm { display: flex; flex-direction: column; gap: 8px; }
.bm-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
</style>
