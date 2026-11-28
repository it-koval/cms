<script setup>
// Настройки → SEO → «robots.txt и llms.txt»: the two text files the site gives to search robots and AI services (area set:seo). Saved at once with a button per file, no publish step.
// A file is a draft in a monospace field: «Вернуть стандартный» puts the standard text into the field (still a draft until «Сохранить»). A file of the same name in public/ of the site beats the text: the panel says so.
// Without the right to edit the fields are read-only (the text can still be selected) and the buttons are gone. The rules (dirty, standard, the body of the save) live in seoFiles.js.
import { computed, onMounted, reactive, ref } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import { api } from '@/api/index.js'
import Button from 'primevue/button'
import Card from 'primevue/card'
import Message from 'primevue/message'
import Tag from 'primevue/tag'
import Textarea from 'primevue/textarea'
import Icon from '@/components/ui/Icon.vue'
import PanelError from './PanelError.vue'
import PanelLoading from './PanelLoading.vue'
import { STATUS_PT } from './messagePt.js'
import ReadOnlyNote from '@/components/ui/ReadOnlyNote.vue'
import { useToast } from '@/components/ui/useToast.js'
import { useConfirm } from '@/components/ui/useConfirm.js'
import { app, can } from '@/stores/app.js'
import { siteOrigin } from '@/utils/format.js'
import { FILES, canResetToDefault, draftsOf, fileName, isDirty, savePatch } from './seoFiles.js'
import { t } from '@/i18n/index.js'

const toast = useToast()
const confirm = useConfirm()
const canEdit = computed(() => can('set:seo', 'edit'))

const loading = ref(true)
const loadError = ref('')
const files = ref(null) // the answer of the server for the saved files
const drafts = reactive({ robots: '', llms: '' })
const errors = reactive({})
const saving = reactive({})
const justSaved = reactive({}) // «Сохранено» next to the button until the field is touched again

const TITLES = { robots: t('integrations.sf_robots_title'), llms: t('integrations.sf_llms_title') }
const INTROS = { robots: t('integrations.sf_robots_intro'), llms: t('integrations.sf_llms_intro') }
const FILE_WARNS = { robots: t('integrations.sf_robots_file'), llms: t('integrations.sf_llms_file') }

function fill(next) {
  files.value = next
  Object.assign(drafts, draftsOf(next))
}

async function load() {
  loading.value = true
  try {
    fill(await api.settings.getSeoFiles())
    loadError.value = ''
  } catch (e) {
    loadError.value = e.message || t('integrations.sf_load_failed')
  } finally {
    loading.value = false
  }
}
onMounted(load)

const dirty = (k) => isDirty(drafts[k], files.value[k])
const showReset = (k) => canEdit.value && canResetToDefault(drafts[k], files.value[k])
// leaving with a text not saved: another segment, another item, another screen
const confirmLeave = () => (files.value && FILES.some((k) => dirty(k)) ? confirm({
  title: t('settings.leave_title'), message: t('integrations.sf_leave_message'),
  confirmLabel: t('settings.leave_confirm'), cancelLabel: t('people.btn_stay'), danger: true,
}) : true)
onBeforeRouteLeave(confirmLeave)
onBeforeRouteUpdate(confirmLeave)
const siteLink = (k) => `${siteOrigin(app.siteInfo.domain)}/${fileName(k)}`

function touch(k) {
  delete errors[k]
  justSaved[k] = false
}
function resetToDefault(k) {
  drafts[k] = files.value[k].default
  touch(k)
}
function undo(k) {
  drafts[k] = files.value[k].text
  touch(k)
}

/** Saves one file (the other draft stays as it is, even if it is changed too). */
async function save(k) {
  if (saving[k] || !dirty(k) || !canEdit.value) return
  delete errors[k]
  saving[k] = true
  try {
    const body = savePatch(drafts, files.value)
    const res = await api.settings.saveSeoFiles({ [k]: body[k] })
    files.value = { ...files.value, [k]: res[k] }
    drafts[k] = res[k].text
    justSaved[k] = true
    toast.show(t('integrations.sf_saved', { name: fileName(k) }))
  } catch (e) {
    const details = e && e.details && typeof e.details === 'object' && !Array.isArray(e.details) ? e.details : {}
    if (details[k]) errors[k] = details[k]
    else toast.error((e && e.message) || t('integrations.sf_save_failed'))
  } finally {
    saving[k] = false
  }
}
</script>
<template>
  <div class="sf">
    <ReadOnlyNote v-if="!loading && !loadError && !canEdit" :text="t('integrations.sf_readonly')" />
    <PanelLoading v-if="loading" :rows="6" />
    <PanelError v-else-if="loadError" :text="loadError" :retry-label="t('integrations.btn_retry')" @retry="load" />
    <template v-else>
      <Card v-for="k in FILES" :key="k" class="st-card" role="region" :aria-labelledby="`sf-${k}-h`">
        <template #title>
          <div class="sf-head">
            <h2 :id="`sf-${k}-h`">{{ TITLES[k] }}</h2>
            <Tag :severity="files[k].custom ? 'success' : 'secondary'" :value="files[k].custom ? t('integrations.sf_custom') : t('integrations.sf_default')" />
            <Button as="a" class="sf-open" variant="text" size="small" :href="siteLink(k)" target="_blank" rel="noopener" :label="t('integrations.sf_open')">
              <template #icon="slot"><Icon :class="slot.class" name="external" size="s14" /></template>
            </Button>
          </div>
        </template>
        <template #subtitle><span :id="`sf-${k}-d`">{{ INTROS[k] }}</span></template>
        <template #content>
          <Message v-if="files[k].file" class="sf-warn" severity="warn" :closable="false" :pt="STATUS_PT">
            <template #icon><Icon name="alert" size="s16" /></template>
            {{ FILE_WARNS[k] }}
          </Message>

          <div :class="['field', 'sf-field', { 'is-error': !!errors[k], 'is-changed': dirty(k) }]">
            <div class="lbl">
              <label :for="`sf-${k}-t`">{{ t('integrations.sf_text_label', { name: fileName(k) }) }}</label>
              <span class="mark"><span class="pmark" aria-hidden="true"><i /></span>{{ t('integrations.changed') }}</span>
            </div>
            <Textarea
              :id="`sf-${k}-t`" v-model="drafts[k]" class="sf-text" rows="12" :auto-resize="false" spellcheck="false" autocomplete="off" autocapitalize="off" wrap="off" fluid
              :readonly="!canEdit" :invalid="!!errors[k]" :aria-invalid="errors[k] ? 'true' : undefined" :aria-describedby="`sf-${k}-d` + (errors[k] ? ` sf-${k}-e` : '')"
              @input="touch(k)"
            />
            <div v-if="errors[k]" :id="`sf-${k}-e`" class="err"><Message severity="error" variant="simple" size="small"><template #icon><Icon name="alert" size="s16" /></template>{{ errors[k] }}</Message></div>
          </div>

          <div v-if="canEdit" class="sf-bar">
            <Button type="button" data-action="save" :loading="!!saving[k]" :disabled="!dirty(k) || saving[k]" :label="t('integrations.btn_save')" @click="save(k)">
              <template #icon="slot"><Icon :class="slot.class" name="save" size="s16" /></template>
            </Button>
            <Button v-if="dirty(k)" type="button" variant="outlined" severity="secondary" :disabled="saving[k]" :label="t('integrations.ml_undo')" @click="undo(k)" />
            <Button v-if="showReset(k)" type="button" variant="outlined" severity="secondary" :disabled="saving[k]" :label="t('integrations.sf_reset')" @click="resetToDefault(k)" />
            <span v-if="dirty(k)" class="muted">{{ t('integrations.ml_unsaved') }}</span>
            <span v-else-if="justSaved[k]" class="muted" role="status">{{ t('integrations.sf_saved_state') }}</span>
          </div>
        </template>
      </Card>
    </template>
  </div>
</template>

<style scoped>
.sf-head{display:flex;align-items:center;flex-wrap:wrap;gap:6px 10px;margin-bottom:2px}
.sf-head h2{font-size:var(--t-md);font-weight:650;margin:0}
.sf-head :deep(.sf-open){margin-left:auto}
.sf-warn{margin-bottom:8px}
.sf-field{margin-top:6px}
.sf :deep(.sf-text){font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:var(--t-sm);line-height:1.5;min-height:200px;white-space:pre;overflow:auto}
.sf-bar{display:flex;align-items:center;flex-wrap:wrap;gap:10px;margin:14px 0 4px}
</style>
