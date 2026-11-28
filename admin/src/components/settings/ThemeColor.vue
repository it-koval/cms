<script setup>
// One colour of «Оформление админки»: a colour picker, the hex written out, the palette 50–950 the server made from it and the check «can text be read on it».
// The palette and the check come from the server (AdminTheme: OKLCH), so the picture here is exactly what a save would apply.
//   v-model  '#RRGGBB'     check { ink, ratio, level, ok, white, dark, text, textAdjusted }     ladder { 50: '#…', … }     error  text under the field
import { computed, ref, watch } from 'vue'
import ColorPicker from 'primevue/colorpicker'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import Icon from '@/components/ui/Icon.vue'
import { tip } from '@/primevue/tip.js'
import { formatNumber, t } from '@/i18n/index.js'
import { fieldAria } from '@/components/form/fieldProps.js'

const props = defineProps({
  modelValue: { type: String, required: true },
  label: { type: String, required: true },
  help: { type: String, default: '' },
  id: { type: String, required: true },
  check: { type: Object, default: null },
  ladder: { type: Object, default: null },
  error: { type: String, default: '' },
  disabled: { type: Boolean, default: false },
})
const emit = defineEmits(['update:modelValue'])

const text = ref(props.modelValue)
const slip = ref('') // what was typed when it was not a colour (shown until the next edit)
// the field is not rewritten while the person types: «#FFD» is not turned into «#FFDDFF» under the cursor
watch(() => props.modelValue, (v) => { if (full(text.value) !== v) text.value = v })

const LIVE = /^#?[0-9a-f]{6}$/i // a colour is applied as soon as it has six digits
const SHORT = /^#?[0-9a-f]{3}$/i // ... the short form #abc when the field is left
function full(v) {
  let h = String(v).trim().replace(/^#/, '')
  if (h.length === 3) h = h.split('').map((c) => c + c).join('')
  return '#' + h.toUpperCase()
}
function onText(v) {
  text.value = String(v ?? '')
  slip.value = ''
  if (LIVE.test(text.value.trim())) emit('update:modelValue', full(text.value))
}
function onBlur() {
  const v = text.value.trim()
  if (LIVE.test(v) || SHORT.test(v)) {
    emit('update:modelValue', full(v))
    text.value = full(v)
  } else {
    if (v) slip.value = t('settings.theme_color_slip', { value: v, kept: props.modelValue })
    text.value = props.modelValue
  }
}
// ColorPicker (format hex) speaks six digits without «#», in lower case; the same colour again (it announces what it was given) changes nothing
const onPick = (v) => {
  const next = '#' + String(v ?? '').toUpperCase()
  if (!/^#[0-9A-F]{6}$/.test(next) || next === props.modelValue.toUpperCase()) return
  slip.value = ''
  emit('update:modelValue', next)
}
const pickerLabel = computed(() => t('settings.theme_color_pick', { label: props.label }))
// the readonly preview input of ColorPicker is the control that takes focus: the aria of the field goes there (ColorPicker has no aria props of its own)
const pickerPt = computed(() => ({ preview: { ...fieldAria(props.id, props.help, validation.value), 'aria-label': pickerLabel.value } }))

const ratio = computed(() => (props.check ? formatNumber(props.check.ratio, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : ''))
const validation = computed(() => slip.value || props.error || (props.check && !props.check.ok ? t('settings.theme_unreadable', { ratio: ratio.value }) : ''))
const adjusted = t('settings.theme_text_adjusted').split('{color}') // the colour sits between the two halves of the sentence
const steps = computed(() => (props.ladder ? Object.entries(props.ladder) : []))
</script>
<template>
  <div :class="['field', 'tc', { 'is-error': error || (check && !check.ok) }]">
    <label :for="id + '-hex'">{{ label }}</label>
    <div v-if="help" :id="id + '_h'" class="help">{{ help }}</div>
    <div class="tc-row">
      <ColorPicker :input-id="id" format="hex" :model-value="modelValue.slice(1).toLowerCase()" :disabled="disabled" :invalid="!!validation" append-to="body" :pt="pickerPt" @update:model-value="onPick" />
      <InputText :id="id + '-hex'" class="tc-hex" type="text" :model-value="text" maxlength="7" spellcheck="false" autocomplete="off" :disabled="disabled" :invalid="!!validation" v-bind="fieldAria(id, help, validation)" @update:model-value="onText" @blur="onBlur" />
      <span v-if="check" class="tc-sample" :style="{ background: modelValue, color: check.ink }" aria-hidden="true">{{ t('settings.theme_sample') }}</span>
    </div>
    <ul v-if="steps.length" class="tc-pal" :aria-label="t('settings.theme_palette_aria', { label })">
      <li v-for="[step, hex] in steps" :key="step" v-tooltip.top="tip(`${step} · ${hex}`)">
        <span class="tc-sw" :style="{ background: hex }" /><span class="tc-n">{{ step }}</span>
      </li>
    </ul>
    <div v-if="slip" :id="id + '_e'" class="err"><Message severity="error" variant="simple" size="small"><template #icon><Icon name="alert" size="s16" /></template>{{ slip }}</Message></div>
    <div v-else-if="error" :id="id + '_e'" class="err"><Message severity="error" variant="simple" size="small"><template #icon><Icon name="alert" size="s16" /></template>{{ error }}</Message></div>
    <div v-else-if="check && check.ok" class="tc-check ok"><Message severity="success" variant="simple" size="small"><template #icon><Icon name="check" size="s16" /></template>{{ check.ink === '#FFFFFF' ? t('settings.theme_readable_white', { ratio }) : t('settings.theme_readable_dark', { ratio }) }}</Message></div>
    <div v-else-if="check" :id="id + '_e'" class="err"><Message severity="error" variant="simple" size="small"><template #icon><Icon name="alert" size="s16" /></template>{{ t('settings.theme_unreadable', { ratio }) }}</Message></div>
    <div v-if="check && check.ok && check.textAdjusted" class="help tc-note">{{ adjusted[0] }}<span class="tc-dot" :style="{ background: check.text }" aria-hidden="true" /> {{ check.text }}{{ adjusted[1] }}</div>
  </div>
</template>

<style scoped>
.tc-row{display:flex;align-items:center;gap:10px}
.tc-hex{width:120px;flex:none;font-variant-numeric:tabular-nums;text-transform:uppercase}
.tc-sample{display:inline-grid;place-items:center;width:44px;height:36px;border-radius:var(--r);font-weight:650;border:1px solid var(--hair);flex:none}
.tc-pal{list-style:none;margin:6px 0 0;padding:0;display:grid;grid-template-columns:repeat(11,minmax(0,1fr));gap:3px;max-width:520px}
.tc-pal li{display:flex;flex-direction:column;align-items:center;gap:3px;min-width:0}
.tc-sw{display:block;width:100%;height:28px;border-radius:4px;box-shadow:inset 0 0 0 1px rgba(20,24,28,.1)}
.tc-n{font-size:var(--t-xs);color:var(--ink-3);font-variant-numeric:tabular-nums}
.tc-check{margin-top:4px}
.tc-check :deep(.p-message){background:none;border:0;outline:0;box-shadow:none}
.tc-check :deep(.p-message-content){padding:0;gap:6px;align-items:flex-start}
.tc-note{margin-top:2px}
.tc-dot{display:inline-block;width:10px;height:10px;border-radius:50%;vertical-align:-1px;box-shadow:inset 0 0 0 1px rgba(20,24,28,.15)}
@media (max-width:767px){.tc-n{display:none}}
</style>
