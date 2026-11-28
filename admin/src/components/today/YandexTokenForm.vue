<script setup>
// The token field of «Яндекс Вебмастер»: a Password of PrimeVue (an eye shows and hides it), the connect button and the hint. Loaded on demand by YandexWebmasterCard.
// The typed token is the parent's (v-model): an error never clears it.
import Button from 'primevue/button'
import Password from 'primevue/password'
import { t } from '@/i18n/index.js'

defineProps({
  modelValue: { type: String, default: '' },
  error: { type: String, default: '' },
  busy: { type: Boolean, default: false },
  label: { type: String, required: true },
  tokenLink: { type: String, default: '' },
  howTo: { type: String, default: '' },
})
defineEmits(['update:modelValue', 'submit'])
</script>

<template>
  <form class="ym-form" @submit.prevent="$emit('submit')">
    <div :class="['field', { 'is-error': error }]">
      <label for="ym-token">{{ t('ui.ym_token_label') }}</label>
      <div class="row">
        <Password
          :model-value="modelValue" input-id="ym-token" :feedback="false" toggle-mask fluid :invalid="!!error"
          :input-props="{ autocomplete: 'off', spellcheck: false, 'aria-invalid': !!error, 'aria-describedby': error ? 'ym-token-err' : 'ym-token-help' }" @update:model-value="$emit('update:modelValue', $event)"
        />
        <Button type="submit" :disabled="busy" :label="label" />
      </div>
      <p v-if="error" id="ym-token-err" class="ym-err" role="alert">{{ error }}</p>
      <p v-else id="ym-token-help" class="help">
        <template v-if="tokenLink"><a :href="tokenLink" target="_blank" rel="noopener noreferrer">{{ t('ui.ym_get_token') }}</a>{{ t('ui.ym_token_help') }}</template>
        <template v-else>{{ t('ui.ym_no_client') }}<a :href="howTo" target="_blank" rel="noopener noreferrer">{{ t('ui.ym_how_to') }}</a></template>
      </p>
    </div>
  </form>
</template>

<style scoped>
.ym-form .field{margin:0;padding:0}
.ym-form .field:hover{background:none}
.ym-form .row{display:flex;gap:8px;align-items:flex-start}
.ym-form .row .p-password{flex:1;min-width:0}
.ym-form .row .p-button{flex:none}
.ym-form .help a{display:block;width:fit-content;margin:2px 0}
.ym-err{color:var(--red);font-size:var(--t-sm);margin:0}
@media (max-width:767px){.ym-form .row{flex-direction:column;align-items:stretch}}
</style>
