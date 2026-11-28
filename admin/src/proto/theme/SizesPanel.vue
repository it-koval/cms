<script setup>
// Fields and buttons that browserChecks.checkSizes measures. Two copies: the SPEC rules as written, and the same inside .th-fix (padding proposal).
import AutoComplete from 'primevue/autocomplete'
import Button from 'primevue/button'
import DatePicker from 'primevue/datepicker'
import InputText from 'primevue/inputtext'
import MultiSelect from 'primevue/multiselect'
import Password from 'primevue/password'
import Select from 'primevue/select'
import Textarea from 'primevue/textarea'

defineProps({ fix: { type: Boolean, default: false } })
const options = [{ label: 'Option A', value: 'a' }]
</script>

<template>
  <div :class="['sz', { 'th-fix': fix }]">
    <Button label="Button" data-size="btn" />
    <Button label="Small" size="small" data-size="btn-sm" />
    <Button icon="pi pi-plus" aria-label="Add" data-size="btn-icon" />
    <Button icon="pi pi-plus" size="small" aria-label="Add small" data-size="btn-icon-sm" />
    <InputText model-value="Text" aria-label="Text" data-size="input" />
    <Select :options="options" option-label="label" placeholder="Select" aria-label="Select" data-size="select" />
    <MultiSelect :options="options" option-label="label" placeholder="Multi" aria-label="Multi" data-size="multiselect" />
    <DatePicker aria-label="Date" placeholder="Date" data-size="date" />
    <Password aria-label="Password" :feedback="false" data-size="password" />
    <AutoComplete aria-label="Auto" placeholder="Auto" data-size="auto" />
    <Textarea model-value="Area" rows="1" aria-label="Textarea" data-size="textarea" />
  </div>
</template>

<style scoped>
.sz { display: flex; flex-wrap: wrap; gap: 8px; align-items: flex-start; }
</style>
