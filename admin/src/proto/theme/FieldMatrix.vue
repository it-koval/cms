<script setup>
// Fields, messages, tags, badge, switch, a Select with a selected option and a Dialog (for the mask); data-th is what browserChecks.js reads.
import { ref } from 'vue'
import Badge from 'primevue/badge'
import Button from 'primevue/button'
import Checkbox from 'primevue/checkbox'
import Dialog from 'primevue/dialog'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import Select from 'primevue/select'
import Tag from 'primevue/tag'
import ToggleSwitch from 'primevue/toggleswitch'

const text = ref('Text')
const select = ref('b')
const options = [{ label: 'Option A', value: 'a' }, { label: 'Option B', value: 'b' }, { label: 'Option C', value: 'c' }]
const on = ref(true)
const checked = ref(true)
const dialog = ref(false)
const selectRef = ref(null)
defineExpose({ selectRef, open: () => { dialog.value = true }, close: () => { dialog.value = false } })
</script>

<template>
  <div class="fm">
    <div class="fm-row">
      <InputText v-model="text" data-th="input" aria-label="Text field" />
      <InputText model-value="Invalid" invalid aria-label="Invalid field" />
      <InputText model-value="Disabled" disabled aria-label="Disabled field" />
      <Select ref="selectRef" v-model="select" :options="options" option-label="label" option-value="value" aria-label="Select" />
    </div>
    <div class="fm-row">
      <Tag data-th="tag-primary" value="New" />
      <Tag data-th="tag-secondary" severity="secondary" value="Draft" />
      <Tag data-th="tag-danger" severity="danger" value="Error" />
      <Tag data-th="tag-success" severity="success" value="Done" />
      <Tag severity="warn" value="Warn" />
      <Tag severity="info" value="Info" />
      <Badge data-th="badge" value="3" />
      <ToggleSwitch v-model="on" data-th="switch-on" aria-label="Switch" />
      <Checkbox v-model="checked" binary aria-label="Checkbox" />
    </div>
    <Message data-th="msg-error" severity="error" :closable="false">Error message</Message>
    <Message data-th="msg-info" severity="info" :closable="false">Info message</Message>
    <Message severity="success" :closable="false">Success message</Message>
    <Message severity="warn" :closable="false">Warning message</Message>
    <Button label="Open dialog" severity="secondary" outlined @click="dialog = true" />
    <Dialog v-model:visible="dialog" modal header="Dialog" :style="{ width: 'min(24rem, 92vw)' }">
      <p>The mask behind is --itk-mask-background.</p>
    </Dialog>
  </div>
</template>

<style scoped>
.fm { display: flex; flex-direction: column; gap: 8px; }
.fm-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
</style>
