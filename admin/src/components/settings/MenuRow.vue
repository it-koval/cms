<script setup>
// One menu item: reorder arrows, name, link (page of the site or an address), nesting, delete.
// `pages` are the pages that have a version in the menu's language ({ value: address, label: title, draft }); `flag` is the amber warning
// of a link to a page that is not on the site in that language (draft or missing): it never blocks saving.
import { computed } from 'vue'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import Select from 'primevue/select'
import SelectButton from 'primevue/selectbutton'
import Icon from '@/components/ui/Icon.vue'
import { tip } from '@/primevue/tip.js'
import { itemError } from './menuModel.js'
import { t } from '@/i18n/index.js'

const props = defineProps({
  item: { type: Object, required: true },
  child: { type: Boolean, default: false },
  canUp: { type: Boolean, default: false },
  canDown: { type: Boolean, default: false },
  canIndent: { type: Boolean, default: false },
  indentHint: { type: String, default: '' },
  pages: { type: Array, default: () => [] },
  flag: { type: String, default: '' },
  noPagesText: { type: String, default: () => t('settings.menu_no_pages') },
  idBase: { type: String, required: true },
})
const emit = defineEmits(['patch', 'up', 'down', 'indent', 'outdent', 'remove'])

const link = computed(() => props.item.link || { kind: 'page', page: '/', url: '' })
const error = computed(() => itemError(props.item))
const pageOpts = computed(() => {
  const list = props.pages.map((p) => ({ value: p.value, label: p.draft ? t('settings.page_draft_option', { label: p.label }) : p.label }))
  return link.value.page && !list.some((p) => p.value === link.value.page) ? [...list, { value: link.value.page, label: t('settings.page_missing_option', { page: link.value.page }) }] : list
})
const setLink = (patch) => emit('patch', { link: { ...link.value, ...patch } })
const KINDS = computed(() => [{ value: 'page', label: t('settings.menu_kind_page') }, { value: 'url', label: t('settings.menu_kind_url') }])
// SelectButton turns a click on the chosen kind into `null`, Select announces the same page again as a change: neither is a new value
const pickKind = (v) => { if (v != null && v !== link.value.kind) setLink({ kind: v }) }
const pickPage = (v) => { if (v != null && v !== link.value.page) setLink({ page: v }) }
const pagePlaceholder = computed(() => (pageOpts.value.length ? t('settings.menu_choose_page') : props.noPagesText))
</script>
<template>
  <div :class="['mr', { child, bad: !!error, flagged: !!flag && !error }]">
    <div class="mr-main">
      <span class="mr-mv">
        <Button type="button" variant="text" severity="secondary" size="small" :aria-label="t('settings.move_up', { label: item.label })" :disabled="!canUp" @click="emit('up')">
          <template #icon="slot"><Icon :class="slot.class" name="up" size="s14" /></template>
        </Button>
        <Button type="button" variant="text" severity="secondary" size="small" :aria-label="t('settings.move_down', { label: item.label })" :disabled="!canDown" @click="emit('down')">
          <template #icon="slot"><Icon :class="slot.class" name="down" size="s14" /></template>
        </Button>
      </span>
      <div class="mr-f mr-name">
        <label class="sr" :for="idBase + '-l'">{{ t('settings.menu_item_name') }}</label>
        <InputText :id="idBase + '-l'" type="text" :model-value="item.label" maxlength="30" :placeholder="t('settings.menu_item_name')" autocomplete="off" fluid :invalid="!!error && !item.label.trim()" :aria-invalid="error && !item.label.trim() ? 'true' : undefined" @update:model-value="emit('patch', { label: $event ?? '' })" />
      </div>
      <div class="mr-f mr-kind">
        <span :id="idBase + '-k'" class="sr">{{ t('settings.menu_link_kind') }}</span>
        <SelectButton :model-value="link.kind" :options="KINDS" option-label="label" option-value="value" :allow-empty="false" :aria-labelledby="idBase + '-k'" @update:model-value="pickKind" />
      </div>
      <div class="mr-f mr-to">
        <template v-if="link.kind === 'page'">
          <label :id="idBase + '-p_l'" class="sr" :for="idBase + '-p'">{{ t('settings.menu_page') }}</label>
          <Select
            :label-id="idBase + '-p'" :aria-labelledby="idBase + '-p_l'" :model-value="link.page || null" :options="pageOpts" option-label="label" option-value="value" :placeholder="pagePlaceholder"
            filter append-to="body" scroll-height="50vh" fluid :invalid="!!flag" @update:model-value="pickPage"
          />
        </template>
        <template v-else>
          <label class="sr" :for="idBase + '-u'">{{ t('settings.menu_address') }}</label>
          <InputText :id="idBase + '-u'" type="text" :model-value="link.url" :placeholder="t('settings.menu_address_placeholder')" autocomplete="off" fluid @update:model-value="setLink({ url: $event ?? '' })" />
        </template>
      </div>
      <span class="mr-acts">
        <Button v-if="child" v-tooltip.bottom="tip(t('settings.outdent'))" type="button" variant="text" severity="secondary" size="small" :aria-label="t('settings.outdent_aria', { label: item.label })" @click="emit('outdent')">
          <template #icon="slot"><Icon :class="slot.class" name="chevL" size="s14" /></template>
        </Button>
        <span v-else v-tooltip.bottom="tip(indentHint || t('settings.indent'))" class="mr-ind">
          <Button type="button" variant="text" severity="secondary" size="small" :aria-label="t('settings.indent_aria', { label: item.label })" :disabled="!canIndent" @click="emit('indent')">
            <template #icon="slot"><Icon :class="slot.class" name="chevR" size="s14" /></template>
          </Button>
        </span>
        <Button v-tooltip.bottom="tip(t('settings.delete'))" type="button" variant="text" severity="secondary" size="small" :aria-label="t('settings.menu_item_delete_aria', { label: item.label })" @click="emit('remove')">
          <template #icon="slot"><Icon :class="slot.class" name="trash" size="s14" /></template>
        </Button>
      </span>
    </div>
    <div v-if="error" class="err mr-err"><Message severity="error" variant="simple" size="small"><template #icon><Icon name="alert" size="s16" /></template>{{ error }}</Message></div>
    <div v-else-if="flag" class="mr-warn"><Icon name="warn" size="s16" /><span>{{ flag }}</span></div>
  </div>
</template>

<style scoped>
.mr{width:100%;border:1px solid var(--hair);border-radius:var(--r);background:#fff;padding:6px 8px 6px 4px}
.mr.child{background:var(--sheet-2)}
.mr.bad{border-color:var(--red)}
.mr.flagged{border-color:#E3C07A}
.mr.flagged :deep(.mr-to .p-select){border-color:#C79A3E;background:var(--amber-50)}
.mr-main{display:flex;align-items:center;gap:8px}
.mr-mv{display:flex;flex:none}
.mr-name{flex:0 0 210px}
.mr-kind{flex:0 0 176px}
.mr-to{flex:1;min-width:0}
.mr-kind :deep(.p-selectbutton){display:flex;width:100%}
.mr-kind :deep(.p-togglebutton){flex:1}
.mr-acts{display:flex;flex:none}
.mr-err{padding:4px 4px 2px 36px}
.mr-warn{display:flex;gap:8px;align-items:flex-start;padding:6px 8px 3px 36px;font-size:var(--t-sm);line-height:1.4;color:#5C3A00}
.mr-warn .ic{flex:none;color:var(--amber);margin-top:1px}
/* phone: the fields stand one under another, the buttons in a row below */
@media (max-width:767px){
  .mr{padding:10px}
  .mr-main{flex-wrap:wrap;gap:8px}
  .mr-name,.mr-kind,.mr-to{flex:1 1 100%}
  .mr-mv{order:5}
  .mr-acts{order:6;margin-left:auto}
  .mr-err,.mr-warn{padding-left:2px}
}
</style>
