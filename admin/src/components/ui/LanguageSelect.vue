<script setup>
// Content-language select: a Select of PrimeVue whose trigger reads «RU · Русский» and whose list has one row per site language. It replaces every row of
// segmented language buttons, so the control stays the same size with 2 or 20 languages; the list scrolls when it is long. Only for sites with 2+ languages (the caller checks isMulti()).
//   <LanguageSelect :model-value="app.locale" :languages="app.languages.list" label="Язык контента" show-label variant="rail" @update:model-value="switchContentLocale" />
//   <LanguageSelect ref="sel" :model-value="LOC" :languages="app.languages.list" :statuses="states" label="Язык записи" @update:model-value="pickLang" />
// statuses (optional): { [code]: 'published' | 'changed' | 'draft' | 'missing' | { key, count } } — a dot in the trigger and a dot + word in every row
//   (the same four dots everywhere: green = опубликована, magenta = есть правки (count = how many), magenta ring = черновик, grey ring = перевода нет).
// The select does not switch anything itself: it emits update:modelValue (the caller decides, e.g. waits for a save). A refusal (the caller does not change the prop: a cancelled navigation, an API error)
// puts the select back on the last confirmed value on the next tick. Select of PrimeVue emits also when the SAME option is picked again: that changes nothing and emits nothing here.
// Keyboard is that of Select (ArrowUp / ArrowDown, Home, End, Enter, Space, Esc); focus() is exposed (a screen re-mounted by a switch hands the focus back).
// variant: field | rail (on the cyan rail and in the top bar of a phone) | editor (a short code on phones).
import { computed, nextTick, ref, watch } from 'vue'
import Select from 'primevue/select'
import Icon from './Icon.vue'
import { langName, tag } from '@/utils/locales.js'
import { STATE_LABEL } from '@/utils/langWords.js'
import { t } from '@/i18n/index.js'

const props = defineProps({
  modelValue: { type: String, required: true }, // the picked language code
  languages: { type: Array, required: true }, // [{ code, name }]
  statuses: { type: Object, default: null },
  label: { type: String, default: () => t('ui.language') }, // accessible name of the select; shown above it with show-label
  showLabel: { type: Boolean, default: false },
  variant: { type: String, default: 'field' }, // field | rail | editor
  disabled: { type: Boolean, default: false },
})
const emit = defineEmits(['update:modelValue'])

const selectRef = ref(null)
const local = ref(props.modelValue) // what the Select shows as picked; follows the prop, runs ahead of it only until the next tick
watch(() => props.modelValue, (v) => { local.value = v })

function state(code) {
  if (!props.statuses) return null
  const v = props.statuses[code]
  const o = typeof v === 'string' ? { key: v } : v || {}
  const key = STATE_LABEL[o.key] ? o.key : 'missing'
  return { key, text: STATE_LABEL[key] + (key === 'changed' && o.count ? ` · ${o.count}` : '') }
}
const cur = computed(() => props.languages.find((l) => l.code === props.modelValue) || { code: props.modelValue, name: langName(props.modelValue) })
const curState = computed(() => state(cur.value.code))
const options = computed(() => props.languages.map((l) => ({ code: l.code, name: l.name, tag: tag(l.code), st: state(l.code) })))
const name = computed(() => `${props.label}: ${cur.value.name}${curState.value ? ', ' + curState.value.text.toLowerCase() : ''}`)

async function pick(code) {
  if (code == null || code === props.modelValue) { local.value = props.modelValue; return } // the same language again: nothing changes
  local.value = code
  emit('update:modelValue', code)
  await nextTick()
  local.value = props.modelValue // the caller did not take it: back to the confirmed value (a taken one is already in the prop)
}
const combobox = () => selectRef.value?.$el?.querySelector('[role=combobox]')
defineExpose({ focus: () => combobox()?.focus({ preventScroll: true }) })
</script>

<template>
  <div :class="['ls', 'ls-' + variant]">
    <span v-if="showLabel" class="ls-lb" aria-hidden="true">{{ label }}</span>
    <Select
      ref="selectRef" :model-value="local" :options="options" option-label="name" option-value="code" :disabled="disabled" :aria-label="name"
      class="ls-btn" append-to="body" overlay-class="itk-ls-pop" scroll-height="min(50vh, 320px)" @update:model-value="pick"
    >
      <template #value>
        <i v-if="curState" :class="['ls-dot', curState.key]" aria-hidden="true" />
        <b class="ls-tag">{{ tag(cur.code) }}</b><span class="ls-nm">{{ cur.name }}</span>
      </template>
      <template #option="{ option, selected }">
        <span class="ls-ck" aria-hidden="true"><Icon v-if="selected" name="check" size="s14" /></span>
        <b class="ls-tag">{{ option.tag }}</b><span class="ls-nm">{{ option.name }}</span>
        <span v-if="option.st" class="ls-st"><i :class="['ls-dot', option.st.key]" aria-hidden="true" />{{ option.st.text }}</span>
      </template>
      <template #dropdownicon><Icon name="chevD" size="s14" class="ls-ch" /></template>
    </Select>
  </div>
</template>

<style>
.ls { display: inline-flex; flex-direction: column; align-items: stretch; min-width: 0; }
.ls-lb { font-size: var(--t-xs); color: var(--ink-2); margin-bottom: 5px; }
/* the trigger: height 44 px on a phone, 34 px with a mouse, 32 px in the rail (the field height of tokens.css is for ordinary fields) */
.ls .p-select.ls-btn {
  display: inline-flex; align-items: center; height: 44px; min-height: 44px; max-width: 100%; border: 1px solid var(--hair); border-radius: var(--r);
  background: var(--sheet); box-shadow: var(--sh-1); color: var(--ink); font-size: var(--t-base); font-weight: 550; text-align: left;
  transition: background var(--dur), border-color var(--dur), color var(--dur);
}
.ls .p-select.ls-btn:not(.p-disabled):hover { background: var(--sheet-2); border-color: var(--ctl); }
.ls .p-select.ls-btn.p-select-open { border-color: var(--cy); background: var(--cy-50); color: var(--cy-dd); }
.ls .p-select.ls-btn.p-disabled { background: var(--hair-2); border-color: var(--hair-2); color: #7B8A94; box-shadow: none; cursor: not-allowed; opacity: 1; }
.ls .p-select.ls-btn .p-select-label { display: flex; align-items: center; gap: 8px; min-width: 0; padding: 0 4px 0 12px; color: inherit; }
.ls .p-select.ls-btn .p-select-dropdown { width: 30px; color: var(--ink-3); }
.ls-tag { font-weight: 700; font-size: var(--t-sm); letter-spacing: .03em; flex: none; }
.ls-btn .ls-tag::after { content: "·"; margin-left: 8px; font-weight: 400; color: var(--ink-3); }
.ls-nm { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ls-ch { transition: transform var(--dur); }
.ls-btn.p-select-open .ls-ch { transform: rotate(180deg); }
.ls-dot { width: 8px; height: 8px; border-radius: 50%; flex: none; box-sizing: border-box; background: var(--green); }
.ls-dot.changed { background: var(--mag); }
.ls-dot.draft { background: transparent; border: 1.5px solid var(--mag); }
.ls-dot.missing { background: transparent; border: 1.5px solid var(--ink-3); }
.ls-editor { flex: none; }
.ls-editor .ls-btn { box-shadow: none; }
.ls-editor .ls-btn .p-select-label { gap: 4px; padding-inline: 6px 0; }
.ls-editor .ls-btn .ls-nm { display: none; }
/* a phone: the arrow is narrower so the page name next to it keeps the width (320 px) */
.ls.ls-editor .p-select.ls-btn .p-select-dropdown { width: 22px; }
.ls-editor .ls-btn .ls-tag::after { content: none; }

/* on the cyan rail and in the top bar of a phone: compact, on the colours of the rail */
.ls.ls-rail { display: flex; }
.ls.ls-rail .ls-lb { color: var(--rail-ink-2); }
.ls.ls-rail .p-select.ls-btn { width: 100%; border: 0; background: var(--rail-shade); box-shadow: none; color: var(--brand-ink); font-size: var(--t-sm); font-weight: 560; }
.ls.ls-rail .p-select.ls-btn:not(.p-disabled):hover, .ls.ls-rail .p-select.ls-btn.p-select-open { background: var(--rail-shade-2); color: var(--brand-ink); }
.ls.ls-rail .p-select.ls-btn .p-select-label { padding-inline: 10px 0; flex: 1; }
.ls.ls-rail .ls-btn .ls-tag::after { color: var(--rail-ink-2); }
.ls.ls-rail .ls-nm { flex: 1; }
.ls.ls-rail .p-select.ls-btn .p-select-dropdown { color: var(--rail-ink-2); }

/* the list (appended to body): the rows are 44 px, it scrolls when there are many languages; on a phone it is never wider than the screen minus 12 px at each side */
.p-select-overlay.itk-ls-pop { min-width: min(220px, calc(100vw - 24px)); max-width: calc(100vw - 24px); }
.itk-ls-pop .p-select-option { display: flex; align-items: center; gap: 8px; min-height: 44px; }
.ls-ck { width: 16px; flex: none; display: grid; place-items: center; color: var(--brand-text); }
.ls-ck .ic { display: inline-flex; }
.itk-ls-pop .ls-tag { min-width: 24px; color: var(--ink-2); }
.itk-ls-pop .p-select-option-selected .ls-tag { color: var(--brand-text); }
.itk-ls-pop .ls-nm { flex: 1; }
.ls-st { display: inline-flex; align-items: center; gap: 6px; margin-left: 14px; color: var(--ink-3); font-size: var(--t-xs); font-weight: 500; white-space: nowrap; }
@media (min-width: 768px) {
  .ls .p-select.ls-btn { height: 34px; min-height: 34px; }
  .ls.ls-rail .p-select.ls-btn { height: 32px; min-height: 32px; }
  .ls-editor .ls-btn .p-select-label { gap: 8px; padding-inline: 10px 0; }
  .ls-editor .ls-btn .ls-nm { display: inline; }
  .ls.ls-editor .p-select.ls-btn .p-select-dropdown { width: 30px; }
  .ls-editor .ls-btn .ls-tag::after { content: '·'; }
}
</style>
