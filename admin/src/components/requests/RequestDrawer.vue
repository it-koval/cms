<script setup>
// Drawer with one request: contact data, work status, delivery to every messenger (Telegram, MAX; each with its own «Отправить ещё раз»), internal comment.
// Loads the request by id itself; tells the parent (emit 'changed') after anything that changes the list or the rail badge.
// RIGHTS: without «Править» in Заявки the status, the note and «Отправить ещё раз» are only shown.
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import Button from 'primevue/button'
import Drawer from 'primevue/drawer'
import Message from 'primevue/message'
import SelectButton from 'primevue/selectbutton'
import Skeleton from 'primevue/skeleton'
import Textarea from 'primevue/textarea'
import Timeline from 'primevue/timeline'
import Icon from '@/components/ui/Icon.vue'
import StatusChip from '@/components/ui/StatusChip.vue'
import { useLayer } from '@/components/ui/overlayStack.js'
import { skeletonRows } from '@/components/ui/skeletonRows.js'
import { workTag } from './workTag.js'
import RequestDetails from './RequestDetails.vue'
import { byKey, schema } from '@/schema/registry.js'
import { requestNote } from './requestNote.js'
import { useConfirm } from '@/components/ui/useConfirm.js'
import { api } from '@/api/index.js'
import { can } from '@/stores/app.js'
import { useToast } from '@/components/ui/useToast.js'
import { fmtDT, fmtTime } from '@/utils/format.js'
import { isMulti, langName, tag as langTag } from '@/utils/locales.js'
import Tag from 'primevue/tag'
import { tip } from '@/primevue/tip.js'
import { WORK_STATUSES, channelName, channelsOf, chipOf, commentOf, deliveryFailed, resendOutcome, sendableOf, workLabel, workOf } from '@/composables/requestMeta.js'
import { t } from '@/i18n/index.js'

const props = defineProps({ requestId: { type: Number, default: null } })
const emit = defineEmits(['close', 'changed'])
const toast = useToast()
const confirm = useConfirm()

const req = ref(null)
const loading = ref(false)
const busy = ref(false)
const sending = ref('') // '' | 'all' | a channel being sent again
const deleting = ref(false)
const note = shallowRef(null)
let generation = 0

const canEdit = computed(() => can('requests', 'edit'))
const canDelete = computed(() => can('requests', 'delete'))
const open = computed(() => props.requestId != null)
const layer = useLayer({ close: () => emit('close'), scrollLock: true })
const STATUS_OPTIONS = WORK_STATUSES.map(([value, label]) => ({ value, label }))
// SelectButton keeps its own copy of the value and changes it before the server answers: this local model is put back by hand after a refusal (SPEC 4.7 K-2)
const workModel = ref('new')
watch(() => (req.value ? workOf(req.value) : 'new'), (v) => { workModel.value = v }, { immediate: true })
const work = computed(() => (req.value ? workOf(req.value) : 'new'))
const failed = computed(() => !!req.value && deliveryFailed(req.value))
const channels = computed(() => (req.value ? channelsOf(req.value) : []))
const sendable = computed(() => (req.value ? sendableOf(req.value) : []))
const form = computed(() => req.value && byKey(schema.forms, req.value.form))

async function load(id) {
  const current = ++generation
  req.value = null
  note.value = null
  busy.value = false
  sending.value = ''
  loading.value = id != null
  if (id == null) return
  try {
    const data = await api.requests.get(id)
    if (current !== generation) return
    req.value = data
    note.value = requestNote(commentOf(data), (comment) => api.requests.update(id, { comment }))
  } catch (e) {
    if (current !== generation) return
    toast.error(e.message || t('ui.rd_open_failed'))
    emit('close')
  } finally {
    if (current === generation) loading.value = false
  }
}
watch(() => props.requestId, load, { immediate: true })
onBeforeUnmount(() => { generation++ })

async function pick(status) {
  workModel.value = status ?? work.value
  if (!req.value || !status || busy.value || sending.value || status === work.value) {
    await nextTick()
    workModel.value = work.value // the same status again, or nothing chosen: the confirmed value stays on screen
    return
  }
  const current = generation
  const id = req.value.id
  busy.value = true
  try {
    const updated = await api.requests.update(id, { work: status })
    emit('changed')
    if (current !== generation) return
    req.value = updated
    toast.show(t('ui.rd_status_set', { id, status: workLabel(status) }))
  } catch (e) {
    if (current === generation) {
      workModel.value = work.value // refused: back to what the server has
      toast.error(e.message || t('ui.rd_status_failed'))
    }
  } finally {
    if (current === generation) busy.value = false
  }
}

async function resend(channel) {
  if (!req.value || busy.value || sending.value) return
  const current = generation
  const id = req.value.id
  sending.value = channel || 'all'
  try {
    const updated = await api.requests.resend(id, channel ? { channel } : undefined)
    emit('changed')
    if (current !== generation) return
    req.value = updated
    const out = resendOutcome(updated, channel)
    if (out.state === 'queued') toast.show(t('ui.rd_queued'))
    else if (out.state === 'pending') toast.error(t('ui.rd_not_sent'))
    else if (out.state === 'failed') toast.error(out.error || t('ui.rd_resend_failed'))
    else toast.show(t('ui.rd_delivered', { id }))
  } catch (e) {
    if (current === generation) toast.error(e.message || t('ui.rd_resend_failed'))
  } finally {
    if (current === generation) sending.value = ''
  }
}

async function saveComment() {
  const session = note.value
  if (!session || !session.dirty || session.saving) return
  try {
    await session.save()
    if (note.value === session) toast.show(t('ui.rd_note_saved'))
  } catch (e) {
    if (note.value === session) toast.error(e.message || t('ui.rd_note_failed'))
  }
}

async function remove() {
  if (!req.value || busy.value || sending.value || deleting.value) return
  const id = req.value.id
  if (!(await confirm({ title: t('ui.rd_delete_title', { id }), message: t('ui.rd_delete_message'), confirmLabel: t('ui.rd_delete_confirm'), danger: true }))) return
  deleting.value = true
  try {
    await api.requests.remove(id)
  } catch (e) {
    toast.error(e.message || t('ui.rd_delete_failed'))
    return
  } finally {
    deleting.value = false
  }
  note.value = null // nothing to save into a request that is gone: the leave guard must not ask about it
  req.value = null
  toast.show(t('ui.rd_deleted', { id }))
  emit('changed')
  emit('close')
}

// Closing, Back and navigating to another request all go through the same guard.
async function mayLeave() {
  const session = note.value
  if (!session || (!session.dirty && !session.saving)) return true
  try {
    await session.save()
    return true
  } catch (e) {
    return confirm({
      title: t('settings.leave_title'), message: t('collections.leave_unsaved_text', { reason: e.message || t('ui.rd_note_failed') }),
      confirmLabel: t('settings.leave_confirm'), cancelLabel: t('settings.stay'), danger: true,
    })
  }
}
onBeforeRouteLeave(mayLeave)
onBeforeRouteUpdate((to, from) => to.params.id === from.params.id || mayLeave())
</script>

<template>
  <Drawer
    :visible="open" v-bind="layer.bind" position="right" :header="req ? t('ui.rd_title', { id: req.id }) : t('ui.rd_title_plain')" class="rd-drawer" :style="{ width: 'min(480px, 100vw)' }" :close-on-escape="false" :block-scroll="true"
    @update:visible="(v) => !v && emit('close')"
  >
    <div v-if="loading && !req" class="itk-sk" aria-busy="true" :aria-label="t('ui.loading')"><Skeleton v-for="r in skeletonRows(7)" :key="r.key" :width="r.width" :height="r.height" /></div>
    <template v-else-if="req">
      <div class="rd-head">
        <Tag :value="workLabel(work)" v-bind="workTag(work)" />
        <span class="muted num rd-when">{{ fmtDT(req.dt) }}</span>
        <Tag v-if="isMulti() && req.locale" class="lg rd-lg" severity="secondary" v-tooltip="tip(langName(req.locale))"><span aria-hidden="true">{{ langTag(req.locale) }}</span><span class="sr"> ({{ langName(req.locale) }})</span></Tag>
      </div>

      <section class="rd-sec">
        <div class="rd-h">
          {{ t('ui.rd_delivery') }}
          <Tag v-if="req.queuedChannels?.length" severity="secondary" role="status" :value="t('ui.rd_queued')" />
          <StatusChip v-else :status="failed ? 'failed' : req.delivery === 'pending' ? 'pending' : 'delivered'" />
        </div>
        <Message v-if="failed && !req.queuedChannels?.length" severity="error" :closable="false"><b>{{ t('ui.rd_failed_lead') }}</b> {{ t('ui.rd_failed_text') }}</Message>
        <ul v-if="channels.length" class="rd-ch">
          <li v-for="c in channels" :key="c.channel">
            <div class="rd-ch-h">
              <b>{{ channelName(c.channel) }}</b>
              <Tag v-if="req.queuedChannels?.includes(c.channel)" severity="secondary" role="status" :value="t('ui.rd_queued')" />
              <StatusChip v-else :status="chipOf(c.state)" />
              <Button
                v-if="c.state === 'failed' && canEdit && !req.queuedChannels?.includes(c.channel)" class="rd-ch-b" size="small" variant="outlined" severity="secondary" :loading="sending === c.channel" :disabled="busy || !!sending"
                :label="t('ui.rd_resend_channel', { channel: channelName(c.channel) })" @click="resend(c.channel)"
              ><template #icon><Icon name="refresh" size="s14" /></template></Button>
            </div>
          </li>
        </ul>
        <div v-if="sendable.length && canEdit" class="rd-send">
          <Button
            v-for="c in sendable.filter((c) => !req.queuedChannels?.includes(c))" :key="c" size="small" variant="outlined" severity="secondary" :loading="sending === c" :disabled="busy || !!sending"
            :label="t('ui.rd_send_channel', { channel: channelName(c) })" @click="resend(c)"
          ><template #icon><Icon name="send" size="s14" /></template></Button>
        </div>
        <Timeline class="rd-log" :value="req.log" layout="vertical" align="left">
          <template #marker="{ item }"><span :class="['d', { f: item[0] === 'fail' }]" /></template>
          <template #content="{ item }"><span :class="{ f: item[0] === 'fail' }">{{ item[1] }}<small class="num">{{ fmtTime(item[2]) }}</small></span></template>
        </Timeline>
        <Button v-if="failed && canEdit && !channels.length && !req.queuedChannels?.length" class="rd-resend" :loading="sending === 'all'" :disabled="busy || !!sending" :label="t('ui.rd_resend')" @click="resend()"><template #icon><Icon name="refresh" size="s16" /></template></Button>
      </section>

      <RequestDetails :request="req" :form="form" />

      <section class="rd-sec">
        <div class="rd-h" id="rd-work">{{ t('ui.rd_status') }}</div>
        <SelectButton :model-value="workModel" :options="STATUS_OPTIONS" option-label="label" option-value="value" :allow-empty="false" :disabled="busy || !!sending || !canEdit" aria-labelledby="rd-work" @update:model-value="pick" />
        <p class="muted rd-hint">{{ t(canEdit ? 'ui.rd_status_hint_edit' : 'ui.rd_status_hint_view') }}</p>
      </section>

      <section class="rd-sec">
        <label class="rd-h" for="rd-note">{{ t('ui.rd_note') }}</label>
        <Textarea id="rd-note" v-model="note.text" rows="3" maxlength="500" :readonly="!canEdit" :placeholder="canEdit ? t('ui.rd_note_placeholder') : t('ui.rd_note_none')" />
        <div class="rd-note-f">
          <span class="muted rd-hint">{{ t('ui.rd_note_hint') }}</span>
          <Button v-if="canEdit" size="small" variant="outlined" severity="secondary" :disabled="!note.dirty || note.saving" :label="t('ui.save')" @click="saveComment()"><template #icon><Icon name="save" size="s14" /></template></Button>
        </div>
      </section>
    </template>
    <template #footer>
      <Button v-if="req && canDelete" class="rd-del" type="button" severity="danger" variant="outlined" :loading="deleting" :disabled="busy || !!sending" :label="t('ui.rd_delete')" @click="remove"><template #icon><Icon name="trash" size="s14" /></template></Button>
      <Button variant="outlined" severity="secondary" :label="t('ui.close')" @click="emit('close')" />
    </template>
  </Drawer>
</template>

<style scoped>
.rd-head{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.rd-when{font-size:var(--t-sm)}
.rd-head .rd-lg{margin-left:0}
.rd-sec{display:flex;flex-direction:column;gap:8px}
.rd-h{font-weight:620;display:flex;align-items:center;gap:10px}
.rd-hint{font-size:var(--t-sm);line-height:1.4}
.rd-resend{align-self:flex-start}
.rd-send{display:flex;flex-wrap:wrap;gap:8px}
.rd-ch{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}
.rd-ch-h{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.rd-ch-b{margin-left:auto}
.rd-log{margin:0}
.rd-log :deep(.p-timeline-event){min-height:0;padding:0 0 8px}
.rd-log :deep(.p-timeline-event-opposite){display:none}
.rd-log :deep(.p-timeline-event-content){padding:0 0 0 6px;font-size:var(--t-sm)}
.rd-log :deep(.d){display:block;width:8px;height:8px;border-radius:50%;background:var(--cy)}
.rd-log :deep(.d.f){background:var(--red)}
.rd-log :deep(small){margin-left:8px;color:var(--ink-3)}
.rd-log :deep(.f){color:var(--red)}
.rd-note-f{display:flex;align-items:center;gap:12px;justify-content:space-between}
.rd-del{margin-right:auto}
</style>
