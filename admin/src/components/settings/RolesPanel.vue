<script setup>
// Роли: a role = a set of permissions. The list (name, what it allows, how many users, «Встроенная» tag) and the editor of one role: name, description, the permission
// matrix (PermissionMatrix, rows generated from the site's structure) and, for pages, the template scope.
// Built-in roles open read-only with «Дублировать, чтобы изменить»; custom roles can be created («Новая роль» / «Дублировать»), renamed, edited (saved with the bar at the
// bottom) and deleted (people who have the role are moved to another one first).
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import { api } from '@/api/index.js'
import { app, can, refreshCurrentUser, useLocaleGuard } from '@/stores/app.js'
import Button from 'primevue/button'
import Card from 'primevue/card'
import Column from 'primevue/column'
import Dialog from 'primevue/dialog'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import Select from 'primevue/select'
import Tag from 'primevue/tag'
import ToggleSwitch from 'primevue/toggleswitch'
import Toolbar from 'primevue/toolbar'
import Icon from '@/components/ui/Icon.vue'
import ReadOnlyNote from '@/components/ui/ReadOnlyNote.vue'
import AdaptiveTable from '@/components/ui/AdaptiveTable.vue'
import { useLayer } from '@/components/ui/overlayStack.js'
import { tip } from '@/primevue/tip.js'
import { fieldPt } from '@/components/form/fieldProps.js'
import PanelError from './PanelError.vue'
import PanelLoading from './PanelLoading.vue'
import PermissionMatrix from './PermissionMatrix.vue'
import { articleTemplates, covers, permissionAreas, ROLE_TOO_BIG } from '@/utils/permissions.js'
import { clone, same } from '@/utils/objects.js'
import { t } from '@/i18n/index.js'

import { useToast } from '@/components/ui/useToast.js'
import { useConfirm } from '@/components/ui/useConfirm.js'

const toast = useToast()
const confirm = useConfirm()

const roles = ref([])
const users = ref([])
const loading = ref(true)
const loadError = ref('')
const openId = ref(null)
const rowClick = (event) => startEdit(event.data)

const areas = computed(() => permissionAreas())
const articles = computed(() => articleTemplates())

async function load() {
  try {
    const [r, u] = await Promise.all([api.users.listRoles(), api.users.list()])
    roles.value = r
    users.value = u
    loadError.value = ''
  } catch (e) {
    loadError.value = e.message || t('people.roles_load_failed')
  } finally {
    loading.value = false
  }
}
onMounted(load)

/* ---- the open role: a draft next to the saved role ---- */
const role = computed(() => roles.value.find((r) => r.id === openId.value) || null)
const draft = reactive({ name: '', description: '', perms: {}, templates: null })
const submitted = ref(false)
const saving = ref(false)
const serverError = ref('')
// rights of the person at the screen: without «Править» the roles can only be looked at; without «Удалять» they cannot be deleted
const canEdit = computed(() => can('set:users', 'edit'))
const canDelete = computed(() => can('set:users', 'delete'))
const readonly = computed(() => !!role.value && (role.value.builtin || !canEdit.value))

function startEdit(r) {
  openId.value = r.id
  Object.assign(draft, { name: r.name, description: r.description || '', perms: clone(r.perms), templates: clone(r.templates) })
  submitted.value = false
  serverError.value = ''
}
// the same rights in another order of keys are the same rights
const permsKey = (o) => Object.keys(o).sort().map((k) => k + ':' + o[k].join()).join('|')
const dirty = computed(() => !!role.value && !role.value.builtin && (
  draft.name.trim() !== role.value.name || draft.description.trim() !== (role.value.description || '') || permsKey(draft.perms) !== permsKey(role.value.perms) || !same(draft.templates, role.value.templates)
))
const nameError = computed(() => {
  const n = draft.name.trim()
  if (!n) return t('people.roles_name_required')
  if (n.length > 40) return t('people.roles_name_too_long')
  if (roles.value.some((r) => r.id !== openId.value && r.name.toLowerCase() === n.toLowerCase())) return t('people.roles_name_taken')
  return ''
})
const templateError = computed(() => (Array.isArray(draft.templates) && !draft.templates.length && (draft.perms.pages || []).length ? t('people.roles_template_required', { all: t('people.matrix_all_templates') }) : ''))
const usersOf = (r) => users.value.filter((u) => u.roleId === r.id)

async function save() {
  submitted.value = true
  serverError.value = ''
  if (nameError.value || templateError.value) return
  saving.value = true
  try {
    const next = await api.users.updateRole(openId.value, {
      name: draft.name, description: draft.description, perms: draft.perms,
      templates: (draft.perms.pages || []).length ? draft.templates : null,
    })
    await load()
    startEdit(roles.value.find((r) => r.id === next.id) || next)
    refreshCurrentUser() // the rights of the person at the screen may have changed
    toast.show(t('people.roles_saved', { name: next.name }))
  } catch (e) {
    serverError.value = e.message || t('people.roles_save_failed')
  } finally {
    saving.value = false
  }
}
function discard() {
  startEdit(role.value)
  toast.show(t('people.roles_discarded'))
}

/* ---- leaving with unsaved edits: back to the list, another tab, another screen, another content language ---- */
const confirmLeave = () => (dirty.value ? confirm({
  title: t('people.roles_leave_title'), message: t('people.roles_leave_message'),
  confirmLabel: t('people.roles_leave_confirm'), cancelLabel: t('people.btn_stay'), danger: true,
}) : true)
onBeforeRouteLeave(confirmLeave)
onBeforeRouteUpdate(confirmLeave)
useLocaleGuard(confirmLeave)
async function back() { if (await confirmLeave()) { openId.value = null; load() } }

/* ---- new role / duplicate ---- */
const dlg = reactive({ open: false, name: '', description: '' })
const dlgSubmitted = ref(false)
const dlgSaving = ref(false)
const dlgServer = ref('')
const dlgError = computed(() => {
  const n = dlg.name.trim()
  if (!n) return t('people.roles_name_required')
  if (n.length > 40) return t('people.roles_name_too_long')
  if (roles.value.some((r) => r.name.toLowerCase() === n.toLowerCase())) return t('people.roles_name_taken')
  return ''
})
function openNew() { Object.assign(dlg, { open: true, name: '', description: '' }); dlgSubmitted.value = false; dlgServer.value = '' }
async function create() {
  dlgSubmitted.value = true
  dlgServer.value = ''
  if (dlgError.value) return
  dlgSaving.value = true
  try {
    const r = await api.users.createRole({ name: dlg.name, description: dlg.description })
    dlg.open = false
    await load()
    startEdit(roles.value.find((x) => x.id === r.id) || r)
    toast.show(t('people.roles_created', { name: r.name }))
  } catch (e) {
    dlgServer.value = e.message || t('people.roles_create_failed')
  } finally {
    dlgSaving.value = false
  }
}
async function duplicate(r) {
  if (openId.value && !(await confirmLeave())) return
  let name = t('people.roles_copy_name', { name: r.name })
  for (let i = 2; roles.value.some((x) => x.name.toLowerCase() === name.toLowerCase()); i++) name = t('people.roles_copy_name_n', { name: r.name, n: i })
  try {
    const copy = await api.users.createRole({ name, description: r.description, copyOf: r.id })
    await load()
    startEdit(roles.value.find((x) => x.id === copy.id) || copy)
    const trimmed = permsKey(copy.perms) !== permsKey(r.perms) // nobody can hand out more than he has himself
    toast.show(t(trimmed ? 'people.roles_copied_trimmed' : 'people.roles_copied', { name: copy.name }))
  } catch (e) {
    toast.error(e.message || t('people.roles_copy_failed'))
  }
}

/* ---- delete ---- */
const del = reactive({ open: false, role: null, moveTo: '', saving: false, error: '' })
const moveTargets = computed(() => roles.value.filter((r) => del.role && r.id !== del.role.id))
const moveChoices = computed(() => moveTargets.value.map((r) => ({ id: r.id, name: r.name, disabled: !covers(app.user, r) })))
const pickMove = (v) => { if (v != null && v !== del.moveTo) del.moveTo = v } // Select announces the same option again as a change
async function finishDelete(r, moveTo) {
  const res = await api.users.removeRole(r.id, { moveTo })
  if (openId.value === r.id) openId.value = null
  await load()
  refreshCurrentUser()
  toast.show(res.moved ? t('people.roles_deleted_moved', { name: r.name, count: res.moved }) : t('people.roles_deleted', { name: r.name }))
}
async function askDelete(r) {
  if (r.builtin) return
  if (r.id === openId.value && !(await confirmLeave())) return
  if (r.users) {
    Object.assign(del, { open: true, role: r, moveTo: '', saving: false, error: '' })
    return
  }
  const ok = await confirm({ title: t('people.roles_delete_title', { name: r.name }), message: t('people.roles_delete_unassigned'), confirmLabel: t('people.btn_delete'), danger: true })
  if (!ok) return
  try { await finishDelete(r, null) } catch (e) { toast.error(e.message || t('people.roles_delete_failed')) }
}
async function confirmDelete() {
  if (!del.moveTo) return
  del.saving = true
  del.error = ''
  try {
    await finishDelete(del.role, del.moveTo)
    del.open = false
  } catch (e) {
    del.error = e.message || t('people.roles_delete_failed')
  } finally {
    del.saving = false
  }
}
const namesOf = (r) => usersOf(r).map((u) => u.name).join(', ')

/* ---- «Требовать двухэтапный вход»: saved at once, for built-in roles too (it is not a right) ---- */
const factorBusy = ref(false)
// the switch is bound to a local model: after an error the code puts it back to what the role says (ToggleSwitch keeps its own copy and does not undo a value the parent refused)
const require2fa = ref(false)
watch(() => role.value?.require2fa, (v) => { require2fa.value = !!v }, { immediate: true })
async function toggleFactor(on) {
  on = !!on
  require2fa.value = on
  if (!role.value || factorBusy.value || on === !!role.value.require2fa) { if (role.value) require2fa.value = !!role.value.require2fa; return } // the same value again, or a request is on its way: nothing to send
  factorBusy.value = true
  try {
    const next = await api.users.updateRole(role.value.id, { require2fa: on })
    const i = roles.value.findIndex((x) => x.id === next.id)
    if (i >= 0) roles.value[i] = { ...roles.value[i], require2fa: !!next.require2fa }
    toast.show(t(on ? 'people.roles_2fa_on' : 'people.roles_2fa_off', { name: next.name }))
  } catch (e) {
    require2fa.value = !!role.value.require2fa // back to the confirmed value
    toast.error(e.message || t('people.save_failed'))
  } finally {
    factorBusy.value = false
  }
}

const layerNew = useLayer({ close: () => { dlg.open = false }, initial: '#rl-new-name', restoreFocus: false })
const layerDel = useLayer({ close: () => { if (!del.saving) del.open = false }, initial: '#rl-move', restoreFocus: false })
const clickRow = () => 'click' // the row opens on a click: the pointer shows it
</script>
<template>
  <ReadOnlyNote v-if="!canEdit" :text="t('people.roles_readonly_note')" />
  <!-- the list of roles -->
  <Card v-if="!role" class="st-card rl" role="region" aria-labelledby="rl-h">
    <template #content>
      <div class="rl-intro">
        <h2 id="rl-h">{{ t('people.roles_title') }}</h2>
        <p class="d">{{ t('people.roles_intro') }}</p>
      </div>
      <div class="rl-tools">
        <span class="num muted">{{ t('people.roles_count', { count: roles.length }) }}</span>
        <Button v-if="canEdit" type="button" :disabled="loading || !!loadError" :label="t('people.roles_new')" @click="openNew">
          <template #icon="slot"><Icon :class="slot.class" name="plus" size="s16" /></template>
        </Button>
      </div>
      <PanelLoading v-if="loading" :rows="5" />
      <div v-else-if="loadError" class="rl-pad"><PanelError :text="loadError" :retry-label="t('people.retry')" @retry="load" /></div>
      <AdaptiveTable v-else :value="roles" data-key="id" :row-class="clickRow" size="small" :table-props="{ 'aria-label': t('people.roles_title') }" @row-click="rowClick">
        <Column :header="t('people.roles_th_role')" class="rl-name">
          <template #body="{ data: r }">
            <Button type="button" class="rl-open" variant="link" :label="r.name" :aria-label="t('people.roles_open_aria', { name: r.name })" @click.stop="startEdit(r)" />
            <Tag v-if="r.builtin" class="rl-tag" severity="secondary" :value="t('people.roles_builtin')"><template #icon="slot"><Icon :class="slot.class" name="lock" size="s14" /></template></Tag>
          </template>
        </Column>
        <Column :header="t('people.roles_th_what')">
          <template #body="{ data: r }"><span class="rl-desc muted">{{ r.description }}</span></template>
        </Column>
        <Column :header="t('people.roles_th_users')" class="rl-n num" header-class="rl-n">
          <template #body="{ data: r }">{{ r.users }}</template>
        </Column>
        <Column class="nw rl-acts">
          <template #header><span class="sr">{{ t('people.actions') }}</span></template>
          <template #body="{ data: r }">
            <span class="rl-btns" @click.stop>
              <Button v-if="canEdit" v-tooltip.bottom="tip(t('people.roles_duplicate'))" type="button" variant="text" severity="secondary" size="small" :aria-label="t('people.roles_duplicate_aria', { name: r.name })" @click="duplicate(r)">
                <template #icon="slot"><Icon :class="slot.class" name="copy" size="s14" /></template>
              </Button>
              <Button v-if="!r.builtin && canDelete" v-tooltip.bottom="tip(t('people.btn_delete'))" type="button" variant="text" severity="secondary" size="small" :aria-label="t('people.roles_delete_aria', { name: r.name })" @click="askDelete(r)">
                <template #icon="slot"><Icon :class="slot.class" name="trash" size="s14" /></template>
              </Button>
            </span>
          </template>
        </Column>
        <template #card="{ data: r }">
          <div class="rl-card click" @click="startEdit(r)">
            <div class="rl-card-top">
              <span class="rl-card-name">
                <Button type="button" class="rl-open" variant="link" :label="r.name" :aria-label="t('people.roles_open_aria', { name: r.name })" @click.stop="startEdit(r)" />
                <Tag v-if="r.builtin" class="rl-tag" severity="secondary" :value="t('people.roles_builtin')"><template #icon="slot"><Icon :class="slot.class" name="lock" size="s14" /></template></Tag>
              </span>
              <span class="rl-btns" @click.stop>
                <Button v-if="canEdit" type="button" variant="text" severity="secondary" size="small" :aria-label="t('people.roles_duplicate_aria', { name: r.name })" @click="duplicate(r)">
                  <template #icon="slot"><Icon :class="slot.class" name="copy" size="s14" /></template>
                </Button>
                <Button v-if="!r.builtin && canDelete" type="button" variant="text" severity="secondary" size="small" :aria-label="t('people.roles_delete_aria', { name: r.name })" @click="askDelete(r)">
                  <template #icon="slot"><Icon :class="slot.class" name="trash" size="s14" /></template>
                </Button>
              </span>
            </div>
            <div v-if="r.description" class="rl-desc muted">{{ r.description }}</div>
            <div class="muted rl-card-n num">{{ t('people.roles_th_users') }}: {{ r.users }}</div>
          </div>
        </template>
      </AdaptiveTable>
    </template>
  </Card>

  <!-- one role -->
  <template v-else>
    <Card class="st-card rl-one" role="region" :aria-label="role.name">
      <template #content>
        <div class="rl-top">
          <Button type="button" variant="text" size="small" class="rl-back" :label="t('people.roles_all')" @click="back">
            <template #icon="slot"><Icon :class="slot.class" name="chevL" size="s14" /></template>
          </Button>
          <span class="grow" />
          <Button v-if="canEdit" type="button" size="small" variant="outlined" severity="secondary" :label="t('people.roles_duplicate')" @click="duplicate(role)">
            <template #icon="slot"><Icon :class="slot.class" name="copy" size="s14" /></template>
          </Button>
          <Button v-if="!role.builtin && canDelete" type="button" size="small" severity="danger" variant="outlined" :label="t('people.roles_delete')" @click="askDelete(role)">
            <template #icon="slot"><Icon :class="slot.class" name="trash" size="s14" /></template>
          </Button>
        </div>

        <div v-if="readonly" class="rl-head">
          <h2>{{ role.name }} <Tag v-if="role.builtin" class="rl-tag" severity="secondary" :value="t('people.roles_builtin')"><template #icon="slot"><Icon :class="slot.class" name="lock" size="s14" /></template></Tag></h2>
          <p class="d">{{ role.description }}</p>
          <Message v-if="role.builtin" class="rl-ro" severity="info" :closable="false">
            <template #icon><Icon name="info" size="s16" /></template>
            <span class="rl-ro-t">{{ t('people.roles_builtin_note') }}<template v-if="canEdit"> {{ t('people.roles_builtin_copy_hint') }}</template></span>
            <Button v-if="canEdit" type="button" size="small" :label="t('people.roles_duplicate_to_edit')" @click="duplicate(role)" />
          </Message>
        </div>
        <div v-else class="rl-head rl-form">
          <div :class="['field', { 'is-error': submitted && !!nameError }]">
            <div class="lbl"><label for="rl-name">{{ t('people.roles_name_label') }}</label></div>
            <InputText id="rl-name" v-model="draft.name" type="text" maxlength="60" autocomplete="off" fluid :invalid="submitted && !!nameError" :aria-invalid="submitted && nameError ? 'true' : undefined" />
            <div v-if="submitted && nameError" class="err"><Message severity="error" variant="simple" size="small"><template #icon><Icon name="alert" size="s16" /></template>{{ nameError }}</Message></div>
          </div>
          <div class="field">
            <div class="lbl"><label for="rl-desc">{{ t('people.description') }}</label></div>
            <InputText id="rl-desc" v-model="draft.description" type="text" maxlength="200" autocomplete="off" fluid :placeholder="t('people.roles_desc_placeholder')" />
          </div>
        </div>

        <div class="rl-users muted"><Icon name="users" size="s14" />
          <template v-if="role.users">{{ t('people.roles_users_with', { count: role.users, names: namesOf(role) }) }}</template>
          <template v-else>{{ t('people.roles_unassigned') }}</template>
        </div>

        <div class="rl-2fa">
          <span class="rl-2fa-l"><ToggleSwitch input-id="rl-2fa" :model-value="require2fa" :disabled="!canEdit || factorBusy" @update:model-value="toggleFactor" /><label for="rl-2fa">{{ t('people.roles_2fa_label') }}</label></span>
          <div class="help">{{ t('people.roles_2fa_help', { save: t('people.btn_save') }) }}</div>
        </div>

        <PermissionMatrix
          :areas="areas" :perms="readonly ? role.perms : draft.perms" :templates="readonly ? role.templates : draft.templates" :readonly="readonly" :keep="role.perms"
          :article-templates="articles" :template-error="submitted ? templateError : ''"
          @update:perms="(v) => (draft.perms = v)" @update:templates="(v) => (draft.templates = v)"
        />
        <Message v-if="serverError" class="rl-err" severity="error" :closable="false">
          <template #icon><Icon name="alert" size="s16" /></template>
          {{ serverError }}
        </Message>
      </template>
    </Card>

    <Toolbar v-if="dirty" class="savebar rl-bar" role="region" :aria-label="t('people.roles_unsaved_aria')">
      <template #start>
        <span class="pmark" aria-hidden="true"><i /></span>
        <span class="rl-bar-t">{{ t('people.roles_unsaved') }}</span>
      </template>
      <template #end>
        <Button type="button" class="sb-b" variant="outlined" severity="secondary" :disabled="saving" :label="t('people.btn_revert')" @click="discard" />
        <Button type="button" class="sb-b sb-main" data-action="save" :loading="saving" :label="t('people.roles_save')" @click="save">
          <template #icon="slot"><Icon :class="slot.class" name="save" size="s16" /></template>
        </Button>
      </template>
    </Toolbar>
  </template>

  <Dialog :visible="dlg.open" modal dismissable-mask :header="t('people.roles_new')" :style="{ width: '500px' }" :close-on-escape="false" v-bind="layerNew.bind" @update:visible="(v) => !v && (dlg.open = false)">
    <form id="rl-form" class="rl-mform" novalidate @submit.prevent="create">
      <div :class="['field', { 'is-error': dlgSubmitted && !!dlgError }]">
        <div class="lbl"><label for="rl-new-name">{{ t('people.roles_name_label') }}</label></div>
        <InputText id="rl-new-name" v-model="dlg.name" type="text" maxlength="60" autocomplete="off" :placeholder="t('people.roles_name_placeholder')" fluid :invalid="dlgSubmitted && !!dlgError" :aria-invalid="dlgSubmitted && dlgError ? 'true' : undefined" />
        <div v-if="dlgSubmitted && dlgError" class="err"><Message severity="error" variant="simple" size="small"><template #icon><Icon name="alert" size="s16" /></template>{{ dlgError }}</Message></div>
      </div>
      <div class="field">
        <div class="lbl"><label for="rl-new-desc">{{ t('people.description') }}</label></div>
        <InputText id="rl-new-desc" v-model="dlg.description" type="text" maxlength="200" autocomplete="off" fluid :placeholder="t('people.roles_desc_placeholder')" />
        <div class="help">{{ t('people.roles_new_help', { duplicate: t('people.roles_duplicate') }) }}</div>
      </div>
      <Message v-if="dlgServer" severity="error" :closable="false">
        <template #icon><Icon name="alert" size="s16" /></template>
        {{ dlgServer }}
      </Message>
    </form>
    <template #footer>
      <Button type="button" variant="outlined" severity="secondary" :label="t('people.btn_cancel')" @click="dlg.open = false" />
      <Button type="submit" form="rl-form" :loading="dlgSaving" :label="t('people.roles_create')" />
    </template>
  </Dialog>

  <Dialog
    :visible="del.open" modal dismissable-mask :header="del.role ? t('people.roles_delete_title', { name: del.role.name }) : t('people.roles_delete')" :style="{ width: '500px' }"
    :close-on-escape="false" v-bind="layerDel.bind" @update:visible="(v) => !v && !del.saving && (del.open = false)"
  >
    <template v-if="del.role">
      <p class="muted rl-dp">{{ t('people.roles_delete_users', { count: del.role.users, names: namesOf(del.role) }) }}</p>
      <div class="field rl-mv">
        <div class="lbl"><label id="rl-move_l" for="rl-move">{{ t('people.roles_move_label') }}</label></div>
        <Select
          label-id="rl-move" aria-labelledby="rl-move_l" :model-value="del.moveTo" :options="moveChoices" option-label="name" option-value="id" option-disabled="disabled" :placeholder="t('people.roles_pick')" append-to="body" fluid
          :pt="fieldPt('select', 'rl-move', !!del.moveTo, '')" @update:model-value="pickMove"
        >
          <template #option="{ option }"><span v-if="option.disabled" v-tooltip.left="tip(ROLE_TOO_BIG)">{{ option.name }}</span><template v-else>{{ option.name }}</template></template>
        </Select>
        <div v-if="del.moveTo" id="rl-move_h" class="help">{{ (moveTargets.find((r) => r.id === del.moveTo) || {}).description }}</div>
      </div>
      <Message v-if="del.error" severity="error" :closable="false">
        <template #icon><Icon name="alert" size="s16" /></template>
        {{ del.error }}
      </Message>
    </template>
    <template #footer>
      <Button type="button" variant="outlined" severity="secondary" :disabled="del.saving" :label="t('people.btn_cancel')" @click="del.open = false" />
      <Button type="button" severity="danger" :loading="del.saving" :disabled="!del.moveTo" :label="t('people.roles_move_delete')" @click="confirmDelete" />
    </template>
  </Dialog>
</template>

<style scoped>
.rl{margin-bottom:16px}
.rl :deep(.p-card-body){padding:0}
.rl-one :deep(.p-card-body){padding:0}
.rl-intro{padding:20px 22px 12px}
.rl-intro h2{font-size:var(--t-md);font-weight:650;margin:0 0 2px}
.rl-intro .d{color:var(--ink-2);font-size:var(--t-sm);max-width:68ch;margin:0}
.rl-tools{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:0 22px 12px}
.rl-pad{padding:14px}
.rl :deep(.p-datatable){padding:0 12px 8px}
.rl :deep(tr.click){cursor:pointer}
.rl :deep(.rl-open.p-button){min-height:0;padding:0;font-weight:580;color:var(--ink);text-align:left;display:inline-flex}
.rl :deep(.rl-open.p-button:hover){color:var(--brand-text);background:none}
/* the name is the link that opens the record: 44 px high where the finger sizes hold (the condition of tokens.css) */
@media (max-width:1199px) and (not ((min-width:768px) and (pointer:fine))){ .rl :deep(.rl-open.p-button){min-height:44px} }
.rl-tag{margin-left:8px;vertical-align:1px}
.rl-desc{font-size:var(--t-sm);max-width:46ch;line-height:1.4}
.rl :deep(th.rl-n),.rl :deep(td.rl-n){width:110px;text-align:right}
.rl-acts{text-align:right}
.rl-btns{display:inline-flex;gap:2px}
.rl-card{display:flex;flex-direction:column;gap:4px;cursor:pointer}
.rl-card-top{display:flex;align-items:center;justify-content:space-between;gap:8px}
.rl-card-name{min-width:0}
.rl-card-n{font-size:var(--t-sm)}
.rl-one{margin-bottom:16px;padding-bottom:18px}
.rl-top{display:flex;align-items:center;gap:8px;padding:12px 14px;border-bottom:1px solid var(--hair)}
.rl-top .grow{flex:1}
.rl-head{padding:18px 22px 4px}
.rl-head h2{font-size:var(--t-lg);font-weight:650;line-height:1.2;margin:0}
.rl-head h2 .rl-tag{font-size:var(--t-xs);vertical-align:3px}
.rl-head .d{color:var(--ink-2);margin-top:4px;max-width:66ch}
.rl-ro{margin-top:14px}
.rl-ro-t{margin-right:12px}
.rl-form{display:grid;grid-template-columns:1fr 1.6fr;gap:0 24px}
.rl-form .field{margin:0 -12px}
.rl-2fa{padding:0 22px 14px}
.rl-2fa-l{display:inline-flex;align-items:center;gap:8px;font-size:var(--t-sm);font-weight:600}
.rl-2fa .help{margin-top:4px;max-width:68ch}
.rl-users{display:flex;align-items:center;gap:8px;padding:6px 22px 14px;font-size:var(--t-sm)}
.rl-err{margin:14px 22px 0}
.rl-bar-t{min-width:0}
@media (min-width:1200px){
  .rl-bar{left:calc(var(--rail-w) + (100vw - var(--rail-w)) / 2);bottom:78px} /* above the toasts, which sit at the bottom edge */
}
@media (max-width:767px){
  .rl-intro{padding:12px 12px 8px}
  .rl-tools{padding:0 12px 10px}
  .rl-head,.rl-2fa,.rl-users{padding-left:12px;padding-right:12px}
  .rl-form{grid-template-columns:1fr}
  .rl-err{margin:14px 12px 0}
  .rl :deep(.p-dataview){padding:0 12px 12px}
}
.rl-mform{display:flex;flex-direction:column}
.rl-mform .field{margin:0 -12px}
.rl-dp{max-width:52ch;margin-bottom:6px}
.rl-mv{margin:0 -12px}
</style>
