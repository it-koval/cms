<script setup>
// INITIAL DRAFT of the 2FA code field (SPEC 13.3 И17): InputOtp, length 6, digits only.
// Stock InputOtp 4.5.5 cannot take "123 456" / "123-456" (it cuts the first `length` characters and drops the paste if
// that slice is not numeric), so every cell gets its own paste handler that strips non-digits and spreads them over all cells.
// It also has `autocomplete` only on the root <div> (useless for password managers), so cells are rendered through the default slot.
import InputOtp from 'primevue/inputotp'
import InputText from 'primevue/inputtext'
import { watch } from 'vue'

const model = defineModel({ type: String, default: '' })
const props = defineProps({
  length: { type: Number, default: 6 },
  name: { type: String, default: 'code' },
  cellLabel: { type: String, default: 'Digit {n} of {total}' },
  invalid: { type: Boolean, default: false },
})
const emit = defineEmits(['complete'])

const digits = (text) => String(text ?? '').replace(/\D+/g, '').slice(0, props.length)

function onPaste(e) {
  e.preventDefault()
  const d = digits(e.clipboardData?.getData('text'))
  if (!d) return
  model.value = d
  const cells = e.target.parentElement.querySelectorAll('input')
  const next = cells[Math.min(d.length, props.length - 1)]
  next?.focus()
}

watch(model, (v) => { if (v.length === props.length) emit('complete', v) })
</script>

<template>
  <InputOtp v-model="model" :length="length" integer-only :name="name" class="otp-field">
    <template #default="{ attrs, events, index }">
      <InputText
        class="p-inputotp-input"
        :value="attrs.value"
        inputmode="numeric"
        :name="`${name}_${index}`"
        :autocomplete="index === 1 ? 'one-time-code' : 'off'"
        :aria-label="cellLabel.replace('{n}', index).replace('{total}', length)"
        :invalid="invalid"
        v-on="{ ...events, paste: onPaste }"
      />
    </template>
  </InputOtp>
</template>
