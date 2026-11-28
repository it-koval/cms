<script setup>
// «Мой профиль»: name and e-mail of the person at the screen, «Сменить пароль» (a form: current password, new, repeat), «Двухэтапный вход» (TwoFactorPanel), «Мои токены для ИИ-ассистентов» (MyTokens), the role shown read-only (an administrator changes it in Настройки → Пользователи).
import { computed, reactive, ref, watch } from 'vue'
import LazyPanel from './LazyPanel.vue'
import { api } from '@/api/index.js'
import { app, refreshCurrentUser } from '@/stores/app.js'
import Avatar from 'primevue/avatar'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import PasswordField from '@/components/form/PasswordField.vue'
import Select from 'primevue/select'
import Icon from './Icon.vue'
import { useLayer } from './overlayStack.js'
import { initialsOf } from '@/utils/format.js'
import { useToast } from './useToast.js'
import { useConfirm } from './useConfirm.js'
import { fieldPt } from '@/components/form/fieldProps.js'
import { locales, setLocale, t } from '@/i18n/index.js'

// AppLayout loads this dialog lazily (on the first opening), so the dialog is not in the first screen. The two panels under the form are lazy too: InputOtp, Fieldset, InputGroup and more
// are fetched only when the person opens the profile (SPEC 13.7: a chunk of the first screen must not pull in what is not seen there).
const loadTwoFactor = () => import('@/components/profile/TwoFactorPanel.vue')
const loadTokens = () => import('@/components/profile/MyTokens.vue')

const props = defineProps({ open: { type: Boolean, default: false } })
const emit = defineEmits(['update:open'])
const toast = useToast()
const confirm = useConfirm()

const form = reactive({ name: '', email: '' })
const submitted = ref(false)
const busy = ref('')
const serverError = ref('')

const pw = reactive({ open: false, current: '', password: '', repeat: '', submitted: false, error: '', server: {} })
// immediate: AppLayout mounts the dialog already open (on the first click), so there is no change of `open` to wait for
watch(() => props.open, (o) => {
  resetPassword() // a closed profile keeps no password in its fields (P2-5): the dialog stays mounted, so the form is emptied here, not by unmounting
  if (!o || !app.user) return
  Object.assign(form, { name: app.user.name, email: app.user.email })
  submitted.value = false
  serverError.value = ''
}, { immediate: true })

const dirty = computed(() => !!app.user && (form.name.trim() !== app.user.name || form.email.trim() !== app.user.email))
const errors = computed(() => ({
  name: form.name.trim() ? '' : t('ui.profile_err_name'),
  email: !form.email.trim() ? t('ui.profile_err_email') : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()) ? '' : t('ui.profile_err_email_typo'),
}))

let closing = false
async function requestClose(value = false) {
  if (value || busy.value || closing) return
  closing = true
  try {
    if (dirty.value && !(await confirm({ title: t('settings.leave_title'), message: t('ui.profile_unsaved'), confirmLabel: t('settings.leave_confirm'), cancelLabel: t('settings.stay'), danger: true }))) return
    emit('update:open', false)
  } finally { closing = false }
}

// one layer: Escape, the cross and a click on the mask all come to requestClose, which asks before it drops what was typed (the parent keeps `open` until it is emitted)
const layer = useLayer({ close: () => requestClose(false), initial: '#pf-name', restoreFocus: false })

async function save() {
  submitted.value = true
  serverError.value = ''
  if (errors.value.name || errors.value.email || !dirty.value) return
  busy.value = 'save'
  try {
    await api.users.update(app.user.id, { name: form.name, email: form.email })
    await refreshCurrentUser()
    emit('update:open', false)
    toast.show(t('ui.profile_saved'))
  } catch (e) {
    serverError.value = e.message || t('ui.profile_save_failed')
  } finally {
    busy.value = ''
  }
}

// «Язык интерфейса»: for every person, for himself; saved at once, and the page reloads in the new language (a language never changes under a running screen)
const localeError = ref('')
// the language select is bound to a local model: when saving fails the code puts it back (Select keeps its own copy of a pick that the parent refused)
const localeModel = ref('')
watch(() => app.user && app.user.localePreference, (v) => { localeModel.value = v || '' }, { immediate: true })
const localeOptions = computed(() => [{ code: '', name: t('i18n.language_default') }, ...locales()])
const localeLabel = computed(() => (localeOptions.value.find((l) => l.code === localeModel.value) || localeOptions.value[0]).name)
async function pickLocale(code) {
  code = code ?? ''
  if (code === (app.user.localePreference || '')) { localeModel.value = code; return } // the same language again: nothing to save
  localeModel.value = code
  await changeLocale(code)
  if (localeError.value) localeModel.value = app.user.localePreference || ''
}
async function changeLocale(code) {
  busy.value = 'locale'
  localeError.value = ''
  try {
    await setLocale(code || null)
  } catch (e) {
    localeError.value = e.message || t('i18n.language_failed')
    busy.value = ''
  }
}

// «Сменить пароль»: the form opens under the button; the server checks the current password (five tries in 15 minutes) and the length of the new one
const MIN_PASSWORD = 10
const pwErrors = computed(() => ({
  current: pw.current ? '' : t('ui.profile_pw_current_required'),
  password: pw.password.length >= MIN_PASSWORD ? '' : t('ui.profile_pw_too_short', { count: MIN_PASSWORD }),
  repeat: pw.repeat === pw.password ? '' : t('ui.profile_pw_mismatch'),
}))
const pwShown = (k) => (pw.submitted ? pwErrors.value[k] || pw.server[k] || '' : '')
function resetPassword() {
  Object.assign(pw, { open: false, current: '', password: '', repeat: '', submitted: false, error: '', server: {} })
}
function openPassword() {
  Object.assign(pw, { open: true, current: '', password: '', repeat: '', submitted: false, error: '', server: {} })
}
async function changePassword() {
  pw.submitted = true
  pw.error = ''
  pw.server = {}
  if (pwErrors.value.current || pwErrors.value.password || pwErrors.value.repeat) return
  busy.value = 'pw'
  try {
    await api.users.changePassword({ current: pw.current, password: pw.password, repeat: pw.repeat })
    pw.open = false
    Object.assign(pw, { current: '', password: '', repeat: '' })
    toast.show(t('ui.profile_pw_changed'))
  } catch (e) {
    const d = (e.details && typeof e.details === 'object') ? e.details : {}
    pw.server = { current: d.current || '', password: d.password || '', repeat: d.repeat || '' }
    if (!pw.server.current && !pw.server.password && !pw.server.repeat) pw.error = e.message || t('ui.profile_pw_failed')
  } finally {
    busy.value = ''
  }
}
</script>
<template>
  <Dialog
    v-if="app.user" :visible="open" modal dismissable-mask :header="t('ui.profile_title')" :style="{ width: '480px' }"
    :close-on-escape="false" v-bind="layer.bind" @update:visible="(v) => !v && requestClose(false)"
  >
    <div class="pf-head">
      <Avatar :label="initialsOf(form.name || app.user.name)" shape="circle" :style="{ width: '48px', height: '48px', fontSize: '18px' }" aria-hidden="true" />
      <div class="pf-id"><b>{{ app.user.roleName }}</b><span class="muted">{{ app.siteInfo.name }}</span></div>
    </div>
    <form id="pf-form" class="pf-form" novalidate @submit.prevent="save">
      <div :class="['field', { 'is-error': submitted && !!errors.name }]">
        <div class="lbl"><label for="pf-name">{{ t('ui.profile_name') }}</label></div>
        <InputText id="pf-name" v-model="form.name" type="text" maxlength="60" autocomplete="off" fluid :invalid="submitted && !!errors.name" :aria-invalid="submitted && errors.name ? 'true' : undefined" :aria-describedby="submitted && errors.name ? 'pf-name-error' : undefined" />
        <div v-if="submitted && errors.name" id="pf-name-error" class="err"><Message severity="error" variant="simple" size="small"><template #icon><Icon name="alert" size="s16" /></template>{{ errors.name }}</Message></div>
      </div>
      <div :class="['field', { 'is-error': submitted && !!errors.email }]">
        <div class="lbl"><label for="pf-email">{{ t('ui.profile_email') }}</label></div>
        <InputText id="pf-email" v-model="form.email" type="text" inputmode="email" maxlength="80" autocomplete="off" fluid :invalid="submitted && !!errors.email" :aria-invalid="submitted && errors.email ? 'true' : undefined" :aria-describedby="submitted && errors.email ? 'pf-email-error' : undefined" />
        <div v-if="submitted && errors.email" id="pf-email-error" class="err"><Message severity="error" variant="simple" size="small"><template #icon><Icon name="alert" size="s16" /></template>{{ errors.email }}</Message></div>
      </div>
      <div class="field">
        <div class="lbl"><label for="pf-role">{{ t('ui.profile_role') }}</label></div>
        <InputText id="pf-role" type="text" :model-value="app.user.roleName" disabled fluid aria-describedby="pf-role_h" />
        <div id="pf-role_h" class="help">{{ t('ui.profile_role_help') }}</div>
      </div>
      <Message v-if="serverError" severity="error" :closable="false">
        <template #icon><Icon name="alert" size="s16" /></template>
        {{ serverError }}
      </Message>
    </form>
    <div class="pf-pw">
      <div class="pf-pw-row">
        <div class="pf-t"><b>{{ t('ui.profile_password') }}</b><span>{{ t('ui.profile_password_hint') }}</span></div>
        <Button v-if="!pw.open" type="button" size="small" variant="outlined" severity="secondary" :label="t('ui.profile_pw_change')" @click="openPassword" />
      </div>
      <form v-if="pw.open" id="pf-pw-form" class="pf-form pf-pw-form" novalidate @submit.prevent="changePassword">
        <div :class="['field', { 'is-error': !!pwShown('current') }]">
          <div class="lbl"><label for="pf-pw-current">{{ t('ui.profile_pw_current') }}</label></div>
          <PasswordField v-model="pw.current" input-id="pf-pw-current" :invalid="!!pwShown('current')" :input-props="{ autocomplete: 'current-password', 'aria-invalid': pwShown('current') ? 'true' : undefined, 'aria-describedby': pwShown('current') ? 'pf-pw-current_e' : undefined }" />
          <div v-if="pwShown('current')" id="pf-pw-current_e" class="err"><Message severity="error" variant="simple" size="small"><template #icon><Icon name="alert" size="s16" /></template>{{ pwShown('current') }}</Message></div>
        </div>
        <div :class="['field', { 'is-error': !!pwShown('password') }]">
          <div class="lbl"><label for="pf-pw-new">{{ t('ui.profile_pw_new') }}</label></div>
          <PasswordField v-model="pw.password" input-id="pf-pw-new" :invalid="!!pwShown('password')" :input-props="{ autocomplete: 'new-password', 'aria-invalid': pwShown('password') ? 'true' : undefined, 'aria-describedby': 'pf-pw-new_h' + (pwShown('password') ? ' pf-pw-new_e' : '') }" />
          <div id="pf-pw-new_h" class="help">{{ t('ui.profile_pw_help', { count: MIN_PASSWORD }) }}</div>
          <div v-if="pwShown('password')" id="pf-pw-new_e" class="err"><Message severity="error" variant="simple" size="small"><template #icon><Icon name="alert" size="s16" /></template>{{ pwShown('password') }}</Message></div>
        </div>
        <div :class="['field', { 'is-error': !!pwShown('repeat') }]">
          <div class="lbl"><label for="pf-pw-repeat">{{ t('ui.profile_pw_repeat') }}</label></div>
          <PasswordField v-model="pw.repeat" input-id="pf-pw-repeat" :invalid="!!pwShown('repeat')" :input-props="{ autocomplete: 'new-password', 'aria-invalid': pwShown('repeat') ? 'true' : undefined, 'aria-describedby': pwShown('repeat') ? 'pf-pw-repeat_e' : undefined }" />
          <div v-if="pwShown('repeat')" id="pf-pw-repeat_e" class="err"><Message severity="error" variant="simple" size="small"><template #icon><Icon name="alert" size="s16" /></template>{{ pwShown('repeat') }}</Message></div>
        </div>
        <Message v-if="pw.error" severity="error" :closable="false">
          <template #icon><Icon name="alert" size="s16" /></template>
          {{ pw.error }}
        </Message>
        <div class="pf-pw-btns">
          <Button type="submit" size="small" data-action="pw-save" :loading="busy === 'pw'" :label="t('ui.profile_pw_save')" />
          <Button type="button" size="small" variant="outlined" severity="secondary" :label="t('ui.cancel')" @click="resetPassword" />
        </div>
      </form>
    </div>
    <div v-if="locales().length > 1" class="pf-2fa">
      <div class="pf-form">
        <div class="field">
          <div class="lbl"><label id="pf-locale_l" for="pf-locale">{{ t('i18n.language_label') }}</label></div>
          <Select
            label-id="pf-locale" aria-labelledby="pf-locale_l" :model-value="localeModel" :options="localeOptions" option-label="name" option-value="code" append-to="body" fluid :disabled="busy === 'locale'"
            :pt="fieldPt('select', 'pf-locale', true, localeError)" @update:model-value="pickLocale"
          >
            <template #value>{{ localeLabel }}</template>
          </Select>
          <div id="pf-locale_h" class="help">{{ t('i18n.language_help') }}</div>
          <div v-if="localeError" id="pf-locale_e" class="err"><Message severity="error" variant="simple" size="small"><template #icon><Icon name="alert" size="s16" /></template>{{ localeError }}</Message></div>
        </div>
      </div>
    </div>
    <div v-if="open" class="pf-2fa"><LazyPanel :loader="loadTwoFactor" /></div>
    <div v-if="open" class="pf-2fa"><LazyPanel :loader="loadTokens" /></div>
    <template #footer>
      <Button type="button" variant="outlined" severity="secondary" :label="dirty ? t('ui.cancel') : t('ui.close')" @click="requestClose(false)" />
      <Button type="submit" form="pf-form" data-action="save" :loading="busy === 'save'" :disabled="!dirty" :label="t('ui.save')" />
    </template>
  </Dialog>
</template>

<style scoped>
.pf-head { display: flex; align-items: center; gap: 14px; margin-bottom: 4px; }
.pf-id { display: flex; flex-direction: column; gap: 2px; }
.pf-id .muted { font-size: var(--t-sm); }
.pf-form { display: flex; flex-direction: column; }
.pf-form .field { margin: 0 -12px; }
.pf-pw { padding: 13px 0 2px; border-top: 1px solid var(--hair-2); margin-top: 6px; }
.pf-pw-row { display: flex; align-items: center; gap: 14px; }
.pf-pw-form { margin-top: 8px; }
.pf-pw-btns { display: flex; gap: 8px; margin-top: 4px; }
.pf-t { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.pf-2fa { padding: 13px 0 2px; border-top: 1px solid var(--hair-2); margin-top: 13px; }
.pf-t b { font-weight: 600; font-size: var(--t-sm); }
.pf-t span { font-size: var(--t-sm); color: var(--ink-2); line-height: 1.4; }
</style>
