<script setup>
// «Новая страница»: the template FIRST (cards: name + one sentence; a template that cannot be added is disabled and says why), then the title, the parent page (only pages the template
// may stand under), the address (made from the title until the person edits it) and the starting content (a first screen with the title, or a copy of another page's sections).
// `template` preselects a card («Добавить статью» in the list of articles); `parentId` = «Добавить дочернюю страницу»: the cards are then judged for that parent. The created page opens in the editor.
import { computed, nextTick, ref, watch } from 'vue'
import { t } from '@/i18n/index.js'
import Dialog from 'primevue/dialog'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import RadioButton from 'primevue/radiobutton'
import Message from 'primevue/message'
import FieldShell from '@/components/form/FieldShell.vue'
import Icon from '@/components/ui/Icon.vue'
import PageSelect from './PageSelect.vue'
import { useLayer } from '@/components/ui/overlayStack.js'
import { api } from '@/api/index.js'
import { useToast } from '@/components/ui/useToast.js'
import { app, can } from '@/stores/app.js'
import { isMulti, reservedCodes } from '@/utils/locales.js'
import { onLang } from '@/utils/langWords.js'
import { nid } from '@/utils/ids.js'
import { clone } from '@/utils/objects.js'
import { PAGE_FIELDS } from '@/schema/pages.js'
import { canPlace } from '@/schema/templates.js'
import { firstTemplate, flatWords, isRootPage, newPageChoices, parentsFor, pickParent, placementOf, topLevelOk } from './pageTemplateRules.js'
import { autoUrl, normalizeUrl, urlError } from './slug.js'
import { flatOptions } from './tree.js'

const props = defineProps({ open: { type: Boolean, default: false }, pages: { type: Array, required: true }, parentId: { type: String, default: null }, template: { type: String, default: '' } })
const emit = defineEmits(['update:open', 'created'])

const toast = useToast()
const F = Object.fromEntries(PAGE_FIELDS.map((f) => [f.k, f]))

const title = ref('')
const url = ref('')
const urlManual = ref(false)
const parent = ref('')
const template = ref('default') // eslint-disable-line vue/no-dupe-keys -- the chosen card; the prop of the same name is only the starting point (read through props.template)
// opened from a flat list («Добавить статью»): the dialog speaks of an article / a product, otherwise of a page
const words = computed(() => flatWords(props.template))
const start = ref('empty') // 'empty' | 'copy'
const source = ref('')
const submitted = ref(false)
const busy = ref(false)
const serverError = ref('')

// the cards: opened under a given parent they are judged for the parent chosen below, otherwise a template is possible when it can stand somewhere
// only the templates the role may write (an author: articles)
const choicesFor = (under) => newPageChoices(props.pages, under).filter((c) => can('pages', 'edit', { template: c.template.key }))
const cards = computed(() => choicesFor(props.parentId ? props.pages.find((p) => p.id === parent.value) || null : undefined))
// pages the new page may stand under: not the home page, and only those its template allows
const parentOptions = computed(() => parentsFor(props.pages, template.value))
const topOk = computed(() => topLevelOk(template.value))
const sourceOptions = computed(() => flatOptions(props.pages))
// another template: the parent stays if it still fits, else the top level, else the first page the template fits under («Статья блога» -> «Блог»)
watch(template, (k) => { parent.value = pickParent(parentsFor(props.pages, k), k, parent.value) })

watch(() => props.open, (o) => {
  if (!o) return
  title.value = ''; url.value = ''; urlManual.value = false; start.value = 'empty'
  const under = props.parentId ? props.pages.find((p) => p.id === props.parentId) : null
  parent.value = under && !isRootPage(under) ? under.id : ''
  template.value = firstTemplate(choicesFor(props.parentId ? under : undefined), props.template, under).template.key
  parent.value = pickParent(parentsFor(props.pages, template.value), template.value, parent.value)
  source.value = ''; submitted.value = false; busy.value = false; serverError.value = ''
})

watch(title, (v) => { if (!urlManual.value) url.value = autoUrl(v, props.pages) })

const titleError = computed(() => (submitted.value && !title.value.trim() ? t('pages.title_required') : ''))
// while the title is empty the address (made from it) is empty too: do not scold twice
const reserved = computed(() => reservedCodes(app.languages.main)) // /en and /en/… are the English version's addresses
const urlErr = computed(() => (urlManual.value || (submitted.value && title.value.trim()) ? urlError(url.value, props.pages, null, '', reserved.value) : '') || serverError.value)
const sourceError = computed(() => (submitted.value && start.value === 'copy' && !source.value ? t('pages.copy_source_required') : ''))
const titleBudget = computed(() => ({ n: [...title.value].length, max: F.title.max }))
const urlBudget = computed(() => ({ n: [...url.value].length, max: F.url.max }))
const overLimit = computed(() => titleBudget.value.n > titleBudget.value.max || urlBudget.value.n > urlBudget.value.max)

function onUrlInput() { urlManual.value = true; serverError.value = '' }
function onUrlBlur() {
  url.value = normalizeUrl(url.value)
  if (!url.value) { urlManual.value = false; url.value = autoUrl(title.value, props.pages) }
}
function useAuto() { urlManual.value = false; serverError.value = ''; url.value = autoUrl(title.value, props.pages) }

const multi = computed(() => isMulti())
const mainOn = computed(() => onLang(app.languages.main))
const siteUrl = computed(() => `${app.siteInfo.domain}${url.value || '/…'}`)
const close = () => emit('update:open', false)
// Escape closes the dialog through the coordinator (SPEC 7.1); a request that is on its way is not abandoned. The Dialog itself returns the focus to the button that opened it.
const layer = useLayer({ close: () => { if (!busy.value) close() }, initial: '#np-title', restoreFocus: false })
const parentChoices = computed(() => [
  topOk.value ? { value: '', label: t('pages.parent_none') } : { value: '', label: t('pages.choose_page'), disabled: true },
  ...parentOptions.value.map((o) => ({ value: o.p.id, label: o.p.title, lvl: o.lvl })),
])
const sourceChoices = computed(() => [
  { value: '', label: t('pages.choose_page'), disabled: true },
  ...sourceOptions.value.map((o) => ({ value: o.p.id, label: `${o.p.title} — ${o.p.url}`, lvl: o.lvl })),
])

async function create() {
  submitted.value = true
  serverError.value = ''
  if (!title.value.trim() || urlError(url.value, props.pages, null, '', reserved.value) || overLimit.value) {
    await nextTick()
    const bad = document.querySelector('.np-dialog [aria-invalid="true"]')
    if (bad) bad.focus()
    return
  }
  if (start.value === 'copy' && !source.value) return
  const place = canPlace(template.value, parent.value ? props.pages.find((p) => p.id === parent.value) : null, props.pages)
  if (!place.ok) { toast.error(place.reason); return }
  busy.value = true
  try {
    let sections = null
    if (start.value === 'copy') {
      const src = await api.pages.get(source.value)
      sections = clone(src.sections).map((s) => ({ ...s, id: nid('s') }))
    }
    const page = await api.pages.create({ title: title.value.trim(), url: url.value.trim(), parentId: parent.value || null, template: template.value, sections })
    emit('created', page)
    close()
  } catch (e) {
    serverError.value = e.status === 409 ? e.message : ''
    if (!serverError.value) toast.error(e.message)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <Dialog
    :visible="open" modal :header="words.title" :style="{ width: '640px' }" :dismissable-mask="!title" :draggable="false" :close-on-escape="false" v-bind="layer.bind"
    @update:visible="emit('update:open', $event)"
  >
    <form id="np-form" class="np-dialog" novalidate @submit.prevent="create">
      <FieldShell :label="t('pages.template_label')" label-id="np-tpl-l">
        <div class="tpls" role="radiogroup" aria-labelledby="np-tpl-l">
          <label v-for="c in cards" :key="c.template.key" :for="'np-tpl-' + c.template.key" :class="['tp', { on: template === c.template.key, off: !c.ok }]">
            <RadioButton v-model="template" :input-id="'np-tpl-' + c.template.key" name="np-tpl" :value="c.template.key" :disabled="!c.ok" />
            <b>{{ c.template.name }}</b>
            <small v-if="c.ok">{{ c.template.about }}</small>
            <small v-else class="why"><Icon name="lock" size="s14" /><span>{{ c.reason }}</span></small>
          </label>
        </div>
      </FieldShell>

      <FieldShell :label="F.title.label" for-id="np-title" :budget="titleBudget" :error="titleError" required>
        <InputText id="np-title" v-model="title" fluid autocomplete="off" :placeholder="words.ph" :invalid="!!titleError" />
      </FieldShell>

      <FieldShell :label="t('pages.parent_label')" for-id="np-parent" label-id="np-parent_l" help-id="np-parent_h" :help="placementOf(template)">
        <PageSelect id="np-parent" labelledby="np-parent_l" describedby="np-parent_h" :model-value="parent" :options="parentChoices" @update:model-value="parent = $event" />
      </FieldShell>

      <FieldShell :label="F.url.label" for-id="np-url" :budget="urlBudget" :error="urlErr" required>
        <InputText id="np-url" v-model="url" fluid autocomplete="off" spellcheck="false" :placeholder="words.phUrl" :invalid="!!urlErr" @input="onUrlInput" @blur="onUrlBlur" />
        <div class="hint">
          <span>{{ t('pages.on_site') }} <b>{{ siteUrl }}</b></span>
          <span v-if="!urlManual" class="muted">{{ t('pages.url_auto_note') }}</span>
          <Button v-else-if="title" type="button" variant="link" size="small" :label="t('pages.url_auto_button')" @click="useAuto" />
        </div>
      </FieldShell>

      <FieldShell :label="t('pages.start_label')" label-id="np-start-l">
        <div class="starts" role="radiogroup" aria-labelledby="np-start-l">
          <label for="np-start-empty" :class="['st', { on: start === 'empty' }]">
            <RadioButton v-model="start" input-id="np-start-empty" name="np-start" value="empty" />
            <span class="ico"><Icon name="doc" size="s20" /></span>
            <span class="tx"><b>{{ t('pages.start_empty') }}</b><small>{{ t('pages.start_empty_about') }}</small></span>
          </label>
          <label for="np-start-copy" :class="['st', { on: start === 'copy' }]">
            <RadioButton v-model="start" input-id="np-start-copy" name="np-start" value="copy" />
            <span class="ico"><Icon name="copy" size="s20" /></span>
            <span class="tx"><b>{{ t('pages.start_copy') }}</b><small>{{ t('pages.start_copy_about') }}</small></span>
          </label>
        </div>
        <div v-if="start === 'copy'" class="src">
          <label class="sr" for="np-src">{{ t('pages.copy_source_label') }}</label>
          <PageSelect id="np-src" :model-value="source" :options="sourceChoices" :invalid="!!sourceError" filter @update:model-value="source = $event" />
          <Message v-if="sourceError" severity="error" variant="simple" size="small"><template #icon><Icon name="alert" size="s16" /></template>{{ sourceError }}</Message>
        </div>
      </FieldShell>

      <p class="note"><Icon name="info" size="s16" />{{ t('pages.new_draft_note') }}</p>
      <p v-if="multi" class="note"><Icon name="globe" size="s16" />{{ t('pages.new_main_note', { language: mainOn }) }}</p>
    </form>

    <template #footer>
      <Button type="button" severity="secondary" variant="outlined" :label="t('pages.cancel')" @click="close" />
      <Button type="submit" form="np-form" :loading="busy" :label="t('pages.create_open')" />
    </template>
  </Dialog>
</template>

<style scoped>
.np-dialog{display:flex;flex-direction:column;gap:2px}
.tpls{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.tp{position:relative;display:flex;flex-direction:column;gap:2px;padding:9px 12px 10px;border:1px solid var(--ctl);border-radius:var(--r);background:#fff;cursor:pointer;transition:border-color var(--dur),background var(--dur),box-shadow var(--dur)}
.tp:hover:not(.off){border-color:var(--ink-3)}
.tp.on{border-color:var(--cy);background:var(--cy-50);box-shadow:0 0 0 3px var(--cy-100)}
.tp:has(input:focus-visible){outline:2px solid var(--cy);outline-offset:2px}
.tp .p-radiobutton,.st .p-radiobutton{position:absolute;top:10px;right:10px}
.tp{padding-right:36px}
.st{padding-right:36px}
.tp b{font-weight:620;line-height:1.25}
.tp small{font-size:var(--t-xs);color:var(--ink-2);line-height:1.4;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.tp.off{background:var(--sheet-2);cursor:not-allowed}
.tp.off b{color:var(--ink-3)}
.tp small.why{display:flex;gap:5px;align-items:flex-start;color:var(--ink-2);-webkit-line-clamp:unset;overflow:visible}
.tp small.why .ic{flex:none;margin-top:1px;color:var(--ink-3)}
.hint{display:flex;flex-wrap:wrap;gap:4px 14px;font-size:var(--t-sm);color:var(--ink-2);align-items:baseline}
.hint b{font-weight:600;color:var(--ink);overflow-wrap:anywhere}
.starts{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.st{position:relative;display:flex;gap:10px;align-items:flex-start;padding:12px;border:1px solid var(--ctl);border-radius:var(--r);background:#fff;cursor:pointer;transition:border-color var(--dur),background var(--dur),box-shadow var(--dur)}
.st:hover{border-color:var(--ink-3)}
.st.on{border-color:var(--cy);background:var(--cy-50);box-shadow:0 0 0 3px var(--cy-100)}
.st:has(input:focus-visible){outline:2px solid var(--cy);outline-offset:2px}
.st .ico{width:32px;height:32px;border-radius:var(--r);display:grid;place-items:center;background:var(--hair-2);color:var(--ink-2);flex:none}
.st.on .ico{background:var(--cy);color:var(--brand-ink)}
.st .tx{display:flex;flex-direction:column;gap:3px;min-width:0}
.st b{font-weight:620;line-height:1.25}
.st small{font-size:var(--t-xs);color:var(--ink-2);line-height:1.4}
.src{margin-top:8px;display:flex;flex-direction:column;gap:5px}
.note{display:flex;gap:8px;align-items:flex-start;margin-top:8px;font-size:var(--t-sm);color:var(--ink-2);line-height:1.45}
.note .ic{margin-top:2px;color:var(--ink-3)}
</style>
