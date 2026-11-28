<script setup>
// Пользователи: who can sign in to the admin of this site. List with search and a role filter, «Пригласить пользователя» (modal; when the site can send mail the person gets
// a link to set his own password, else the one-time password is shown once to the administrator, OneTimePasswordDialog), a row opens the drawer (UserDrawer: edit, reset password, block, delete). Everything is saved at once, like Переадресации.
import { computed, onMounted, reactive, ref } from 'vue'
import { api } from '@/api/index.js'
import { app, can, refreshCurrentUser } from '@/stores/app.js'
import Avatar from 'primevue/avatar'
import Button from 'primevue/button'
import Card from 'primevue/card'
import Column from 'primevue/column'
import Dialog from 'primevue/dialog'
import IconField from 'primevue/iconfield'
import InputIcon from 'primevue/inputicon'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import Select from 'primevue/select'
import Tag from 'primevue/tag'
import Icon from '@/components/ui/Icon.vue'
import ReadOnlyNote from '@/components/ui/ReadOnlyNote.vue'
import AdaptiveTable from '@/components/ui/AdaptiveTable.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import { useLayer } from '@/components/ui/overlayStack.js'
import { initialsOf } from '@/utils/format.js'
import { tip } from '@/primevue/tip.js'
import { fieldPt } from '@/components/form/fieldProps.js'
import PanelError from './PanelError.vue'
import PanelLoading from './PanelLoading.vue'
import { chipSeverity } from '@/utils/chipSeverity.js'
import UserDrawer from './UserDrawer.vue'
import OneTimePasswordDialog from './OneTimePasswordDialog.vue'
import { lastSeen, statusOf } from './userMeta.js'
import { t } from '@/i18n/index.js'
import { covers, ROLE_TOO_BIG } from '@/utils/permissions.js'
import { useToast } from '@/components/ui/useToast.js'

const toast = useToast()
const mailReady = ref(false) // can the site send mail: then «Пригласить» and «Сбросить пароль» send a link

const users = ref([])
const roles = ref([])
const loading = ref(true)
const loadError = ref('')
const q = ref('')
const roleFilter = ref('')
const openId = ref(null)

async function load() {
  try {
    const [u, r, m] = await Promise.all([api.users.list(), api.users.listRoles(), api.users.mailReady().catch(() => ({ ready: false }))])
    users.value = u
    roles.value = r
    mailReady.value = !!(m && m.ready)
    loadError.value = ''
  } catch (e) {
    loadError.value = e.message || t('people.users_load_failed')
  } finally {
    loading.value = false
  }
}
onMounted(load)

// rights of the person at the screen: without «Править» the list can only be looked at; without «Удалять» nobody can be deleted
const canEdit = computed(() => can('set:users', 'edit'))
const canDelete = computed(() => can('set:users', 'delete'))
// a role with more rights than the person at the screen has cannot be given
const assignable = (r) => covers(app.user, r)
const roleName = (id) => (roles.value.find((r) => r.id === id) || {}).name || t('people.users_no_role')
const meId = computed(() => (app.user ? app.user.id : null))
const openUser = computed(() => users.value.find((u) => u.id === openId.value) || null)
// the only active «Администратор» cannot be blocked, deleted or given another role
const lastAdminId = computed(() => {
  const admins = users.value.filter((u) => u.status === 'active' && (roles.value.find((r) => r.id === u.roleId) || {}).preset === 'admin')
  return admins.length === 1 ? admins[0].id : null
})

const shown = computed(() => {
  const needle = q.value.trim().toLowerCase()
  return users.value.filter((u) => (!roleFilter.value || u.roleId === roleFilter.value) && (!needle || `${u.name} ${u.email}`.toLowerCase().includes(needle)))
})
const resetFilters = () => { q.value = ''; roleFilter.value = '' }
// the role filter: «all» is the value '' (Select of PrimeVue shows no label for it by itself: the #value slot reads our model)
const roleOptions = computed(() => [{ id: '', name: t('people.roles_all') }, ...roles.value])
const roleFilterLabel = computed(() => (roleOptions.value.find((r) => r.id === roleFilter.value) || roleOptions.value[0]).name)
// Select announces a pick of the same option again as a change: nothing happens then
const pickRoleFilter = (v) => { if (String(v ?? '') !== roleFilter.value) roleFilter.value = String(v ?? '') }
const roleChoices = computed(() => roles.value.map((r) => ({ id: r.id, name: r.name, disabled: !assignable(r) })))
const openRow = (event) => { openId.value = event.data.id }

/* ---- invite ---- */
// the one-time password of the new person, shown once
const issued = reactive({ open: false, name: '', email: '', password: '', mailError: '' })
function closeIssued() { Object.assign(issued, { open: false, password: '', mailError: '' }) }

const dlg = reactive({ open: false, name: '', email: '', roleId: '' })
const touched = reactive({ name: false, email: false })
const submitted = ref(false)
const saving = ref(false)
const serverError = ref('')

const errors = computed(() => {
  const e = { name: '', email: '' }
  if (!dlg.name.trim()) e.name = t('people.users_err_name')
  const mail = dlg.email.trim()
  if (!mail) e.email = t('people.users_err_email')
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) e.email = t('people.users_err_email_typo')
  else if (users.value.some((u) => u.email.toLowerCase() === mail.toLowerCase())) e.email = t('people.users_err_email_taken')
  return e
})
const showErr = (k) => (touched[k] || submitted.value ? errors.value[k] : '')
const inviteRole = computed(() => roles.value.find((r) => r.id === dlg.roleId) || null)

const layer = useLayer({ close: () => { dlg.open = false }, initial: '#us-name', restoreFocus: false })
const onInviteVisible = (v) => { if (!v) dlg.open = false }

function openInvite() {
  layer.remember(document.activeElement)
  Object.assign(dlg, { open: true, name: '', email: '', roleId: (roles.value.find((r) => r.id === 'editor' && assignable(r)) || roles.value.find(assignable) || {}).id || '' })
  Object.assign(touched, { name: false, email: false })
  submitted.value = false
  serverError.value = ''
}
async function invite() {
  submitted.value = true
  serverError.value = ''
  if (errors.value.name || errors.value.email) return
  saving.value = true
  try {
    const u = await api.users.invite({ name: dlg.name, email: dlg.email, roleId: dlg.roleId })
    dlg.open = false
    if (u.emailed) toast.show(t('people.users_mail_sent', { email: u.email }))
    else Object.assign(issued, { open: true, name: u.name, email: u.email, password: u.password, mailError: u.emailError || '' })
    await load()
    refreshCurrentUser() // «Смотреть как» lists the new person once he is active
  } catch (e) {
    serverError.value = e.message || t('people.users_invite_failed')
  } finally {
    saving.value = false
  }
}

async function onChanged(info = {}) {
  await load()
  refreshCurrentUser() // the rights follow when the person at the screen changed himself
}
const clickRow = () => 'click' // the row opens on a click: the pointer shows it
</script>
<template>
  <ReadOnlyNote v-if="!canEdit" :text="t('people.users_readonly_note')" />
  <Card class="st-card us" role="region" aria-labelledby="us-h">
    <template #content>
      <div class="us-intro">
        <h2 id="us-h">{{ t('people.users_title') }}</h2>
        <p class="d">{{ t('people.users_intro', { roles: t('people.roles_title') }) }}</p>
      </div>
      <div class="st-tools">
        <IconField class="st-search">
          <InputIcon><Icon name="search" size="s16" /></InputIcon>
          <label class="sr" for="us-q">{{ t('people.users_search_label') }}</label>
          <InputText id="us-q" v-model="q" type="search" :placeholder="t('people.users_search_placeholder')" autocomplete="off" fluid />
        </IconField>
        <Select
          class="st-filter" :model-value="roleFilter" :options="roleOptions" option-label="name" option-value="id" :aria-label="t('people.roles_th_role')" append-to="body"
          @update:model-value="pickRoleFilter"
        >
          <template #value>{{ roleFilterLabel }}</template>
        </Select>
        <span class="grow num st-count">{{ t('people.users_count', { count: shown.length }) }}</span>
        <Button v-if="canEdit" type="button" class="st-add" :disabled="loading || !!loadError" :label="t('people.users_invite')" @click="openInvite">
          <template #icon="slot"><Icon :class="slot.class" name="plus" size="s16" /></template>
        </Button>
      </div>

      <PanelLoading v-if="loading" :rows="5" />
      <div v-else-if="loadError" class="us-pad"><PanelError :text="loadError" :retry-label="t('people.retry')" @retry="load" /></div>
      <AdaptiveTable v-else-if="shown.length" :value="shown" data-key="id" :row-class="clickRow" size="small" :table-props="{ 'aria-label': t('people.users_title') }" @row-click="openRow">
        <Column :header="t('people.users_th_user')">
          <template #body="{ data: u }">
            <div class="us-who">
              <Avatar :label="initialsOf(u.name)" shape="circle" :style="{ width: '34px', height: '34px', fontSize: '13px' }" :class="{ 'itk-muted': u.status !== 'active' }" aria-hidden="true" />
              <div class="us-txt">
                <Button type="button" class="us-name" variant="link" :label="u.name" :aria-label="t('people.users_open_aria', { name: u.name })" @click.stop="openId = u.id" /><span v-if="u.id === meId" class="us-me">{{ t('people.users_me') }}</span>
                <div class="us-mail">{{ u.email }}</div>
              </div>
            </div>
          </template>
        </Column>
        <Column :header="t('people.roles_th_role')" class="nw">
          <template #body="{ data: u }"><Tag severity="secondary" :value="roleName(u.roleId)" /></template>
        </Column>
        <Column :header="t('people.users_th_status')" class="nw">
          <template #body="{ data: u }">
            <Tag :severity="chipSeverity(statusOf(u).cls)" :value="statusOf(u).label">
              <template #icon="slot"><span v-if="statusOf(u).dot" :class="[slot.class, 'dot']" aria-hidden="true" /><Icon v-else-if="statusOf(u).icon" :class="slot.class" :name="statusOf(u).icon" size="s14" /></template>
            </Tag>
          </template>
        </Column>
        <Column :header="t('people.users_th_last')" class="nw muted">
          <template #body="{ data: u }">{{ lastSeen(u) }}</template>
        </Column>
        <template #card="{ data: u }">
          <div class="us-card click" @click="openId = u.id">
            <div class="us-who">
              <Avatar :label="initialsOf(u.name)" shape="circle" :style="{ width: '34px', height: '34px', fontSize: '13px' }" :class="{ 'itk-muted': u.status !== 'active' }" aria-hidden="true" />
              <div class="us-txt">
                <Button type="button" class="us-name" variant="link" :label="u.name" :aria-label="t('people.users_open_aria', { name: u.name })" @click.stop="openId = u.id" /><span v-if="u.id === meId" class="us-me">{{ t('people.users_me') }}</span>
                <div class="us-mail">{{ u.email }}</div>
              </div>
            </div>
            <div class="us-meta">
              <Tag severity="secondary" :value="roleName(u.roleId)" />
              <Tag :severity="chipSeverity(statusOf(u).cls)" :value="statusOf(u).label">
                <template #icon="slot"><span v-if="statusOf(u).dot" :class="[slot.class, 'dot']" aria-hidden="true" /><Icon v-else-if="statusOf(u).icon" :class="slot.class" :name="statusOf(u).icon" size="s14" /></template>
              </Tag>
              <span class="muted us-last">{{ t('people.users_th_signin') }}: {{ lastSeen(u) }}</span>
            </div>
          </div>
        </template>
      </AdaptiveTable>
      <EmptyState v-else icon="search" :title="t('people.users_empty_title')" :text="t('people.users_empty_text')">
        <Button type="button" variant="outlined" severity="secondary" :label="t('people.users_reset_search')" @click="resetFilters" />
      </EmptyState>
    </template>
  </Card>

  <UserDrawer
    :user="openUser" :roles="roles" :me-id="meId" :last-admin-id="lastAdminId" :users="users" :can-edit="canEdit" :can-delete="canDelete" :mail-ready="mailReady"
    @close="openId = null" @changed="onChanged"
  />

  <OneTimePasswordDialog :open="issued.open" :name="issued.name" :email="issued.email" :password="issued.password" :mail-error="issued.mailError" invite @update:open="closeIssued" />

  <Dialog :visible="dlg.open" modal dismissable-mask :header="t('people.users_invite')" :style="{ width: '520px' }" :close-on-escape="false" v-bind="layer.bind" @update:visible="onInviteVisible">
    <form id="us-form" class="us-form" novalidate @submit.prevent="invite">
      <div :class="['field', { 'is-error': !!showErr('name') }]">
        <div class="lbl"><label for="us-name">{{ t('people.users_name') }}</label></div>
        <InputText id="us-name" v-model="dlg.name" type="text" maxlength="60" autocomplete="off" :placeholder="t('people.users_name_placeholder')" fluid :invalid="!!showErr('name')" :aria-invalid="showErr('name') ? 'true' : undefined" @blur="touched.name = true" />
        <div v-if="showErr('name')" class="err"><Message severity="error" variant="simple" size="small"><template #icon><Icon name="alert" size="s16" /></template>{{ showErr('name') }}</Message></div>
      </div>
      <div :class="['field', { 'is-error': !!showErr('email') }]">
        <div class="lbl"><label for="us-email">{{ t('people.users_email') }}</label></div>
        <InputText id="us-email" v-model="dlg.email" type="text" inputmode="email" maxlength="80" autocomplete="off" placeholder="name@example.com" fluid :invalid="!!showErr('email')" :aria-invalid="showErr('email') ? 'true' : undefined" @blur="touched.email = true" />
        <div v-if="mailReady" class="help">{{ t('people.users_invite_help_mail') }}</div>
        <div v-else class="help">{{ t('people.users_invite_help_nomail') }}</div>
        <div v-if="showErr('email')" class="err"><Message severity="error" variant="simple" size="small"><template #icon><Icon name="alert" size="s16" /></template>{{ showErr('email') }}</Message></div>
      </div>
      <div class="field">
        <div class="lbl"><label id="us-role_l" for="us-role">{{ t('people.roles_th_role') }}</label></div>
        <Select
          v-model="dlg.roleId" label-id="us-role" aria-labelledby="us-role_l" :options="roleChoices" option-label="name" option-value="id" option-disabled="disabled" append-to="body" fluid
          :pt="fieldPt('select', 'us-role', !!inviteRole, '')"
        >
          <template #option="{ option }"><span v-if="option.disabled" v-tooltip.left="tip(ROLE_TOO_BIG)">{{ option.name }}</span><template v-else>{{ option.name }}</template></template>
        </Select>
        <div v-if="inviteRole" id="us-role_h" class="help">{{ inviteRole.description }}</div>
        <div v-if="roles.some((r) => !assignable(r))" class="help">{{ t('people.users_roles_too_big') }}</div>
      </div>
      <Message v-if="serverError" severity="error" :closable="false">
        <template #icon><Icon name="alert" size="s16" /></template>
        {{ serverError }}
      </Message>
    </form>
    <template #footer>
      <Button type="button" variant="outlined" severity="secondary" :label="t('people.btn_cancel')" @click="dlg.open = false" />
      <Button type="submit" form="us-form" :loading="saving" :label="t('people.users_invite_btn')" />
    </template>
  </Dialog>
</template>

<style scoped>
.us{margin-bottom:16px}
.us :deep(.p-card-body){padding:0}
.us-intro{padding:20px 22px 12px}
.us-intro h2{font-size:var(--t-md);font-weight:650;margin:0 0 2px}
.us-intro .d{color:var(--ink-2);font-size:var(--t-sm);max-width:68ch;margin:0}
.us-pad{padding:14px}
.st-tools{display:flex;align-items:center;flex-wrap:wrap;gap:8px;padding:0 22px 12px}
.st-search{flex:1 1 220px;min-width:0;max-width:340px}
.st-filter{flex:0 1 200px;min-width:0}
.st-count{margin-left:auto;font-size:var(--t-sm);color:var(--ink-2)}
.us :deep(.p-datatable){padding:0 12px 8px}
.us :deep(tr.click){cursor:pointer}
.us-who{display:flex;align-items:center;gap:12px}
.us-txt{min-width:0}
.us-txt :deep(.us-name.p-button){min-height:0;padding:0;font-weight:580;color:var(--ink);text-align:left;display:inline-flex}
.us-txt :deep(.us-name.p-button:hover){color:var(--brand-text);background:none}
/* the name is the link that opens the record: 44 px high where the finger sizes hold (the condition of tokens.css) */
@media (max-width:1199px) and (not ((min-width:768px) and (pointer:fine))){ .us-txt :deep(.us-name.p-button){min-height:44px} }
.us-me{margin-left:8px;font-size:var(--t-xs);font-weight:620;color:var(--brand-text)}
.us-mail{font-size:var(--t-sm);color:var(--ink-2)}
.us-card{display:flex;flex-direction:column;gap:8px;cursor:pointer}
.us-meta{display:flex;align-items:center;flex-wrap:wrap;gap:6px 8px}
.us-last{font-size:var(--t-sm)}
.us-form{display:flex;flex-direction:column}
.us-form .field{margin:0 -12px}
@media (max-width:767px){
  .us-intro{padding:12px 12px 8px}
  .st-tools{padding:0 12px 10px}
  .st-search,.st-filter{flex:1 1 100%;max-width:none}
  .st-count{margin-left:0;flex:1}
  .us :deep(.p-dataview){padding:0 12px 12px}
}
</style>
