<script setup>
// The card of one settings group of the schema («Контакты и соцсети», «Подвал», ...): title, description, fields. Edits a plain settings object through events.
// `readonly` (the role may only look at this group): a note above the card, the fields inert; it is per card, the other cards of the page stay editable.
// The card is the target of the group links of «Основное» (id `card-<group>`, the title takes focus).
// Shows the magenta «Изменено / Отменить изменение» marks (settings differ from the saved ones) and errors passed by the view.
// `marks` (sites with 2+ languages): before every run of fields of one kind a caption says whether they are the TEXTS of the content language
// (field.tr: «Тексты на английском») or shared by all languages («Одно для всех языков»).
import { nextTick, provide, reactive, ref } from 'vue'
import Card from 'primevue/card'
import Message from 'primevue/message'
import Tag from 'primevue/tag'
import { boot } from '@/api/http.js'
import FieldRenderer from '@/components/form/fields/FieldRenderer.vue'
import FieldLayout from '@/components/form/FieldLayout.vue'
import Icon from '@/components/ui/Icon.vue'
import ReadOnlyNote from '@/components/ui/ReadOnlyNote.vue'
import { t } from '@/i18n/index.js'
import { tag } from '@/utils/locales.js'
import { SHARED_LABEL, textsLabel } from './langText.js'
import { STATUS_PT } from './messagePt.js'

const props = defineProps({
  sections: { type: Array, required: true },
  data: { type: Object, required: true },
  changed: { type: Object, required: true }, // Set of changed field keys
  errors: { type: Object, default: () => ({}) },
  marks: { type: Boolean, default: false },
  locale: { type: String, default: '' },
  readonly: { type: Boolean, default: false },
})
const emit = defineEmits(['set', 'revert'])
const analyticsOff = boot().analytics?.enabled === false
provide('formId', 'set')
const root = ref(null)
const open = reactive({})
provide('schemaForm', { open })

async function focusField(path) {
  let fields = props.sections.flatMap((section) => section.fields)
  let rest = String(path)
  let base = ''
  while (rest) {
    const field = fields.find((f) => rest === f.k || rest.startsWith(f.k + '.'))
    if (!field) return false
    const row = field.t === 'repeater' && /^\.(\d+)\.(.+)$/.exec(rest.slice(field.k.length))
    if (!row) break
    let data = props.data
    for (const part of (base + field.k).split('.')) data = data?.[part]
    if (data?.[Number(row[1])]) open[base + field.k] = data[Number(row[1])]._id
    base += field.k + '.' + row[1] + '.'
    rest = row[2]
    fields = field.sub || []
  }
  await nextTick()
  await nextTick()
  const box = root.value?.querySelector(`[data-field-path="${CSS.escape(path)}"]`)
  if (!box) return false
  box.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  box.classList.add('hl')
  setTimeout(() => box.classList.remove('hl'), 1200)
  const control = box.querySelector('[contenteditable="true"],input,textarea,select,[role="combobox"],[role="slider"],[data-focus-target]')
  if (!props.readonly) control?.focus({ preventScroll: true })
  return true
}
defineExpose({ focusField })

/** Neighbouring fields of the same kind go under one caption: [{ tr, fields }]. */
function runs(fields) {
  const out = []
  fields.forEach((f) => {
    const tr = !!f.tr
    const last = out[out.length - 1]
    if (last && last.tr === tr) last.fields.push(f)
    else out.push({ tr, fields: [f] })
  })
  return out
}
</script>

<template>
  <div ref="root">
    <ReadOnlyNote v-if="readonly" :text="t('settings.view_only_card', { title: sections[0] ? sections[0].title : '' })" />
    <div :class="{ 'ro-zone': readonly }" :inert="readonly || undefined">
      <Card v-for="s in sections" :id="'card-' + s.key" :key="s.key" class="st-card set-card" role="region" :aria-labelledby="'sec-' + s.key">
        <template #title><h3 :id="'sec-' + s.key" tabindex="-1">{{ s.title }}</h3></template>
        <template v-if="s.desc" #subtitle>{{ s.desc }}</template>
        <template #content>
          <Message v-if="s.key === 'analytics' && analyticsOff" class="sf-off" severity="warn" size="small" :closable="false" :pt="STATUS_PT">
            <template #icon><Icon name="alert" size="s16" /></template>
            <span><b>{{ t('settings.analytics_off_lead') }}</b> {{ t('settings.analytics_off_text') }}</span>
          </Message>
          <template v-for="(r, i) in runs(s.fields)" :key="i">
            <div v-if="marks" class="sf-cap">
              <Tag v-if="r.tr" severity="secondary" rounded><b>{{ tag(locale) }}</b>{{ textsLabel(locale) }}</Tag>
              <Tag v-else severity="secondary" rounded><Icon name="globe" size="s14" />{{ SHARED_LABEL }}</Tag>
            </div>
            <FieldLayout :items="r.fields">
              <template #default="{ item: f }">
                <FieldRenderer
                  :field="f" :path="f.k" :model-value="data[f.k]" :top="true"
                  :changed="changed.has(f.k)" :error="errors[f.k] || ''"
                  @update:model-value="emit('set', f.k, $event)" @revert="emit('revert', f.k)"
                />
              </template>
            </FieldLayout>
          </template>
        </template>
      </Card>
    </div>
  </div>
</template>

<style scoped>
.sf-off { margin: 0 0 12px; }
@media (max-width: 767px) { .sf-off { margin: 0 0 8px; } }
.sf-cap{margin:10px 0 0}
.sf-cap :deep(.p-tag){gap:6px}
.sf-cap b{font-weight:700;letter-spacing:.02em}
/* a repeater with an error must not paint the inputs of its items red: only the item field that is itself wrong is (the global `.field.is-error input` rule of reset.css goes with stage 9) */
.set-card :deep(.field.is-error .rep-b .field:not(.is-error) input),
.set-card :deep(.field.is-error .rep-b .field:not(.is-error) textarea) { border-color: var(--ctl); background: #fff; }
.set-card :deep(.field.is-error .rep-b .field:not(.is-error) input:focus) { border-color: var(--cy); box-shadow: 0 0 0 3px var(--cy-100); }
</style>
