<script setup>
// The field of a code of the second sign-in factor (SPEC 13.3 И17): InputOtp of PrimeVue, 6 cells, digits only.
// Stock InputOtp 4.5.5 cannot take «123 456» or «123-456» (it cuts the first `length` characters and drops the paste when that piece is not numeric), so every cell gets its own paste handler
// that strips everything but digits and spreads them over all the cells. It has `autocomplete` only on its root <div> (useless for a password manager), so the cells are drawn through the default slot:
// `autocomplete="one-time-code"` on the first cell, `off` on the others. Enter is left to the browser: in any cell it submits the form through its submit button.
//   <OtpField v-model="code" :invalid="!!error" labelled-by="tf-code_l" name="code" />
import InputOtp from 'primevue/inputotp'
import InputText from 'primevue/inputtext'
import { watch } from 'vue'
import { t } from '@/i18n/index.js'

const model = defineModel({ type: String, default: '' })
const props = defineProps({
  length: { type: Number, default: 6 },
  name: { type: String, default: 'code' },
  invalid: { type: Boolean, default: false },
  labelledBy: { type: String, default: '' }, // id of the label of the whole group
  describedBy: { type: String, default: '' }, // id of the error line
})
const emit = defineEmits(['complete'])

const digits = (text) => String(text ?? '').replace(/\D+/g, '').slice(0, props.length)

function onPaste(e) {
  e.preventDefault() // the stock handler would drop what is not only digits
  const d = digits(e.clipboardData?.getData('text'))
  if (!d) return
  model.value = d
  const cells = e.target.parentElement.querySelectorAll('input')
  cells[Math.min(d.length, props.length - 1)]?.focus() // the first empty cell, or the last one when the code is whole
}

watch(model, (v) => { if (v.length === props.length) emit('complete', v) })
</script>

<template>
  <InputOtp v-model="model" :length="length" integer-only :name="name" class="otp-field" role="group" :aria-labelledby="labelledBy || undefined">
    <template #default="{ attrs, events, index }">
      <InputText
        class="p-inputotp-input"
        :value="attrs.value"
        inputmode="numeric"
        :name="`${name}_${index}`"
        :autocomplete="index === 1 ? 'one-time-code' : 'off'"
        :aria-label="t('core.tf_otp_cell', { n: index, total: length })"
        :aria-describedby="describedBy || undefined"
        :invalid="invalid"
        v-on="{ ...events, paste: onPaste }"
      />
    </template>
  </InputOtp>
</template>
