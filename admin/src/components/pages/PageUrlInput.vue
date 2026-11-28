<script setup>
// The address input of «Настройки страницы». The main language edits the whole address; every other language has its prefix fixed in front of the input:
//   [ /en ][ /about-us          ]      v-model = the part after the prefix ('/about-us', '/' for the language's home page)
// Put it inside <FieldShell for-id="…">. An aria-describedby of the caller is kept and the id of the prefix is added to it (the prefix is read as a part of the field);
// every other attribute goes to the input, not to the frame.
//   <PageUrlInput id="ps-url" v-model="slug" prefix="/en" prefix-tip="…" :disabled="…" :invalid="…" @blur="…" @input="…" />
import { computed, useAttrs } from 'vue'
import InputGroup from 'primevue/inputgroup'
import InputGroupAddon from 'primevue/inputgroupaddon'
import InputText from 'primevue/inputtext'
import { tip } from '@/primevue/tip.js'
import { vp } from '@/utils/viewport.js'

defineOptions({ inheritAttrs: false })
const props = defineProps({
  modelValue: { type: String, default: '' },
  id: { type: String, required: true },
  prefix: { type: String, default: '' },
  prefixTip: { type: String, default: '' }, // the hint of the prefix (a tooltip, not on a touch screen)
  disabled: { type: Boolean, default: false },
  invalid: { type: Boolean, default: false },
  placeholder: { type: String, default: '' },
})
const emit = defineEmits(['update:modelValue', 'blur', 'input'])
const attrs = useAttrs()
const pid = computed(() => props.id + '-pre')
const describedby = computed(() => [attrs['aria-describedby'], props.prefix ? pid.value : ''].filter(Boolean).join(' ') || undefined)
const prefixTooltip = computed(() => ({ ...tip(props.prefixTip), disabled: !props.prefixTip || vp.touch }))
</script>

<template>
  <InputGroup :class="{ 'is-invalid': invalid }">
    <InputGroupAddon v-if="prefix" :id="pid" v-tooltip.bottom="prefixTooltip" class="uf-p">{{ prefix }}</InputGroupAddon>
    <InputText
      v-bind="$attrs" :id="id" :model-value="modelValue" :disabled="disabled" :invalid="invalid" :placeholder="placeholder" spellcheck="false" autocomplete="off"
      :aria-describedby="describedby" @update:model-value="emit('update:modelValue', $event)" @input="emit('input', $event)" @blur="emit('blur', $event)"
    />
  </InputGroup>
</template>
