<script setup>
// A password field with its own «show / hide» button (D5 of the browser acceptance). The toggleMask of PrimeVue is a 16 px icon with no role and no tabindex: a finger cannot hit it and
// the keyboard cannot reach it. Here the button is a real Button (44 x 44 px on a phone and a touch tablet, from the --itk-btn-h of tokens.css), with aria-pressed and a name that
// says what it does; it sits after the field in the tab order. Only the visibility changes: the value, the autocomplete hints and the focus stay.
//   <PasswordField v-model="pw" input-id="pf-pw-new" :invalid="!!err" :input-props="{ autocomplete: 'new-password', 'aria-describedby': 'pf-pw-new_h' }" />
// props: modelValue, inputId (the id of the <input>: a <label for> points to it), inputProps (attributes of the <input>), placeholder, disabled, invalid; emits update:modelValue
import { ref } from 'vue'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import Icon from '@/components/ui/Icon.vue'
import { t } from '@/i18n/index.js'

defineProps({
  modelValue: { type: String, default: '' },
  inputId: { type: String, default: undefined },
  inputProps: { type: Object, default: () => ({}) },
  placeholder: { type: String, default: undefined },
  disabled: { type: Boolean, default: false },
  invalid: { type: Boolean, default: false },
})
defineEmits(['update:modelValue'])
const shown = ref(false)
</script>

<template>
  <div class="pwf">
    <InputText
      v-bind="inputProps" :id="inputId" :type="shown ? 'text' : 'password'" :model-value="modelValue" :placeholder="placeholder" :disabled="disabled" :invalid="invalid" fluid
      @update:model-value="$emit('update:modelValue', $event)"
    />
    <Button
      type="button" class="pwf-toggle" variant="text" severity="secondary" :disabled="disabled" :aria-pressed="shown ? 'true' : 'false'" :aria-label="shown ? t('primevue.aria_password_hide') : t('primevue.aria_password_show')"
      @click="shown = !shown"
    ><template #icon><Icon :name="shown ? 'eyeOff' : 'eye'" size="s16" /></template></Button>
  </div>
</template>

<style scoped>
.pwf { display: flex; align-items: center; gap: 4px; width: 100%; min-width: 0; }
.pwf :deep(.p-inputtext) { flex: 1 1 auto; min-width: 0; }
.pwf-toggle { flex: none; }
</style>
