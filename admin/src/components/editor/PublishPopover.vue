<script setup>
// «Опубликовать»: the list of unpublished changes (each row jumps to the place), errors that block publishing,
// «Опубликовать всё» (api.pages.publish) and «Отменить все правки» (api.pages.revert).
// Multilingual sites: everything here acts on the language version on screen only, and the wording says which («Опубликовать английскую версию»);
// the other versions are published separately — a line tells if they have unpublished work of their own.
// A role without «Публиковать» sees the same list with «Отправить на публикацию» (ed.submit): the version then waits for somebody who may publish it.
// A PopoverSheet (SPEC 4.4.3): a Popover under the button from 768 px, a sheet from the bottom on a phone. The top bar calls toggle(event) / hide(); `update:open` says whether the panel is on screen.
import { computed, inject, ref } from 'vue'
import Button from 'primevue/button'
import Menu from 'primevue/menu'
import Message from 'primevue/message'
import PopoverSheet from '@/components/ui/PopoverSheet.vue'
import Icon from '@/components/ui/Icon.vue'
import { useConfirm } from '@/components/ui/useConfirm.js'
import { NO_H1_NOTICE, sectionName } from '@/schema/sections.js'
import { app } from '@/stores/app.js'
import { isMulti } from '@/utils/locales.js'
import { cap, version } from '@/utils/langWords.js'
import { stateOf } from '@/components/pages/langWords.js'
import { t } from '@/i18n/index.js'
import { vp } from '@/utils/viewport.js'
import { EDITOR_KEY, EDITOR_UI_KEY } from './editorState.js'

const emit = defineEmits(['update:open'])
const ed = inject(EDITOR_KEY)
const ui = inject(EDITOR_UI_KEY)
const confirm = useConfirm()
const busy = ref(false)
const pop = ref(null)

const multi = computed(() => isMulti())
const sendMode = computed(() => !ed.canPublish)
const ver = computed(() => version(ed.locale))
const n = computed(() => ed.changes.length)
/** other language versions with work of their own that this button does NOT publish: «русская версия — 2 правки» */
const others = computed(() => app.languages.list
  .filter((l) => l.code !== ed.locale && ed.locales[l.code])
  .map((l) => ({ code: l.code, v: ed.locales[l.code], s: stateOf(ed.locales[l.code]) }))
  .filter((o) => o.s.key === 'draft' || o.s.key === 'changed')
  .map((o) => (o.s.key === 'draft' ? t('editor.pub_other_draft', { ver: version(o.code).nom }) : t('editor.pub_other_edits', { ver: version(o.code).nom, count: o.v.changes }))))
const rows = computed(() => ed.changes.slice(0, 12))
const first = computed(() => ed.errors[0] || null)
/** A never published page: what goes live, in words («3 секции и поля шаблона «Статья блога»»), as a whole sentence about the page. */
const freshText = computed(() => {
  const count = ed.sections.length
  const sections = !!(count || !ed.hasFields)
  const what = sections ? (ed.hasFields ? 'both' : 'sections') : 'tpl'
  return cap(t(`editor.pub_fresh${multi.value ? '_multi' : ''}_${what}`, { ver: ver.value.nom, title: ed.pageTitle, url: ed.page.url, count, name: ed.template ? ed.template.name : '' }))
})
/** The changes of the page, as a whole sentence about it. */
const changesText = computed(() => t(multi.value ? 'editor.pub_changes_multi' : 'editor.pub_changes', { count: n.value, ver: ver.value.gen, title: ed.pageTitle }))
/** Which languages besides this one have work of their own. */
const othersText = computed(() => (others.value.length ? t('editor.pub_only', { ver: ver.value.nom, others: others.value.join('; ') }) : t('editor.pub_only_alone', { ver: ver.value.nom })))
const headText = computed(() => {
  if (sendMode.value) return multi.value ? t('editor.submit_multi', { ver: ver.value.nom }) : t('editor.submit')
  if (multi.value) return fresh.value ? t('editor.pub_first_multi', { ver: ver.value.nom }) : t('editor.pub_what_multi', { ver: ver.value.gen })
  return fresh.value ? t('editor.pub_first') : t('editor.pub_what')
})
const fresh = computed(() => !ed.published)
const close = () => pop.value?.hide()
// the rows of the list: a static Menu; a row without a place on the page (no section) is disabled
// the label of a row is its aria-label (it overrides the text of the slot), so it holds the whole line: name · what · old → new
const lineText = (c) => [c.name, c.label, c.val ? (c.old ? `${c.old} → ${c.val}` : c.val) : ''].filter(Boolean).join(' · ')
const items = computed(() => rows.value.map((c) => ({ label: lineText(c), c, disabled: !c.sec && c.kind !== 'meta' && c.kind !== 'field', command: () => jump(c) })))
defineExpose({ toggle: (event) => pop.value?.toggle(event), hide: close })

function jump(c) {
  close()
  ui.gotoChange(c)
}
function showError() {
  if (!first.value) return
  close()
  ui.gotoError(first.value)
}
async function publish() {
  busy.value = true
  const r = sendMode.value ? await ed.submit() : await ed.publish()
  busy.value = false
  if (r.ok || ed.conflict) close()
  else if (r.error) {
    // the API refused: show the first empty required field
    close()
    if (r.error.scope === 'fields') { ui.gotoError({ scope: 'fields', path: r.error.path, field: r.error.field }); return }
    const sec = ed.secById(r.error.sectionId)
    if (sec) ui.gotoError({ section: sec, path: r.error.path, field: r.error.field })
  }
}
async function revert() {
  const ok = await confirm({
    title: multi.value ? t('editor.revert_title_multi', { ver: ver.value.gen }) : t('editor.revert_title'),
    message: multi.value ? t('editor.revert_msg_multi', { ver: cap(ver.value.nom) }) : t('editor.revert_msg'),
    confirmLabel: t('editor.revert_confirm'), cancelLabel: t('editor.revert_keep'), danger: true,
  })
  if (!ok) return
  close()
  await ed.revertAll()
}
</script>

<template>
  <PopoverSheet ref="pop" class="pub-pop" :header="headText" initial="[data-initial]" @show="emit('update:open', true)" @hide="emit('update:open', false)">
    <div class="pp-h">
      <b v-if="!vp.phone">{{ headText }}</b>
      <div v-if="sendMode" class="muted pp-s">{{ t('editor.pub_send_note') }}</div>
      <div class="muted pp-s">
        <template v-if="fresh">{{ freshText }}</template>
        <template v-else>{{ changesText }}</template>
      </div>
      <div v-if="multi" class="muted pp-s pp-o">{{ othersText }}</div>
    </div>
    <Menu :model="items" class="pp-l" :pt="{ root: { style: 'max-height:260px;overflow:auto' } }">
      <template #item="{ item, props: ip }">
        <a v-bind="ip.action" class="chg-b">
          <span class="pmark" aria-hidden="true"><i /></span>
          <span>
            <b>{{ item.c.name }}</b> · {{ item.c.label }}
            <template v-if="item.c.val"><br><span class="muted"><template v-if="item.c.old"><s>{{ item.c.old }}</s> → </template>{{ item.c.val }}</span></template>
          </span>
        </a>
      </template>
      <template v-if="n > 12" #end><div class="muted pp-more">{{ t('editor.pub_more', { count: n - 12 }) }}</div></template>
    </Menu>
    <Message v-if="!ed.hasH1" class="pp-err" severity="warn" size="small" :pt="{ root: { role: 'status', 'aria-live': 'polite' } }">
      <template #icon><Icon name="alert" size="s16" /></template>
      <span>{{ NO_H1_NOTICE }} {{ t('editor.pub_h1_ok') }}</span>
    </Message>
    <Message v-if="first" class="pp-err" severity="error" size="small">
      <template #icon><Icon name="alert" size="s16" /></template>
      <span>
        <b>{{ sendMode ? t('editor.pub_cant_send') : t('editor.pub_cant_publish') }}</b>
        <template v-if="first.scope === 'fields'"> {{ t('editor.pub_err_tpl', { name: ed.template.name, field: first.field.label }) }}</template>
        <template v-else> {{ t('editor.pub_err_section', { name: sectionName(first.section.type), field: first.field.label }) }}</template>
        <Button type="button" variant="link" size="small" class="pp-show" :label="t('editor.pub_show')" @click="showError" />
      </span>
    </Message>
    <div class="pp-f">
      <Button type="button" severity="secondary" variant="outlined" :label="t('editor.pub_not_now')" @click="close" />
      <Button
        type="button" :loading="busy" :disabled="!!first || !n" :data-initial="!first && !!n ? '' : undefined" :label="sendMode ? t('editor.submit') : multi ? t('editor.pub_all_multi', { ver: ver.acc }) : t('editor.pub_all')" @click="publish"
      />
    </div>
    <div v-if="ed.published && n" class="pp-r">
      <Button type="button" variant="text" severity="danger" size="small" :label="multi ? t('editor.revert_btn_multi', { ver: ver.gen }) : t('editor.revert_btn')" @click="revert"><template #icon><Icon name="undo" size="s14" /></template></Button>
    </div>
  </PopoverSheet>
</template>

<style scoped>
.pp-h { padding: 12px 14px 6px; }
.pp-s { font-size: var(--t-sm); margin-top: 2px; }
.pp-o { margin-top: 6px; }
.pp-l { width: 100%; min-width: 0; border: 0; border-radius: 0; border-top: 1px solid var(--hair-2); border-bottom: 1px solid var(--hair-2); background: none; }
.pp-l b { font-weight: 620; }
.pp-more { padding: 7px 14px; font-size: var(--t-sm); }
.chg-b { display: grid; grid-template-columns: 14px 1fr; gap: 8px; width: 100%; padding: 7px 14px; text-align: left; font-size: var(--t-sm); line-height: 1.35; color: var(--ink); text-decoration: none; }
.pp-err { margin: 10px 12px 0; }
.pp-show.p-button { color: var(--ink); min-height: 0; padding: 0; vertical-align: baseline; }
.pp-f { display: flex; gap: 8px; align-items: center; justify-content: flex-end; padding: 12px 14px; }
.pp-r { padding: 0 8px 8px; border-top: 1px solid var(--hair-2); padding-top: 8px; }
</style>
