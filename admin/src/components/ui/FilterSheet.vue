<script setup>
// The filters of a list. On a desktop and a tablet the fields stay where they are (this component draws nothing around them);
// on a phone they sit behind one button «Фильтры» with the number of the active ones, and open as a sheet from the bottom edge (SPEC 4.7, 7.2).
//   <FilterSheet :count="activeFilters" @reset="resetFilters"> <Select …/> <Select …/> </FilterSheet>
// `count` = how many filters are on (0 = none); `reset` is offered in the sheet only while count > 0.
import { ref } from 'vue'
import Button from 'primevue/button'
import Drawer from 'primevue/drawer'
import Icon from './Icon.vue'
import { useLayer } from './overlayStack.js'
import { vp } from '@/utils/viewport.js'
import { t } from '@/i18n/index.js'

defineProps({
  count: { type: Number, default: 0 },
  title: { type: String, default: () => t('ui.filters') },
})
defineEmits(['reset'])
const open = ref(false)
const layer = useLayer({ close: () => { open.value = false }, scrollLock: true })
const show = (event) => { layer.remember(event?.currentTarget); open.value = true }
</script>

<template>
  <slot v-if="!vp.phone" />
  <template v-else>
    <Button
      :class="['fs-btn', { 'is-on': count > 0 }]" variant="outlined" severity="secondary" :label="title" :badge="count ? String(count) : undefined" badge-severity="secondary"
      aria-haspopup="dialog" :aria-label="count ? `${title} (${t('ui.filters_on', { count })})` : undefined" @click="show"
    >
      <template #icon><Icon name="filter" size="s16" /></template>
    </Button>
    <Drawer
      :visible="open" v-bind="layer.bind" position="bottom" class="itk-sheet filter-sheet" :header="title" :close-on-escape="false" :block-scroll="true" modal dismissable
      @update:visible="(v) => { if (!v) open = false }"
    >
      <div class="fs-body"><slot /></div>
      <template #footer>
        <Button v-if="count" variant="outlined" severity="secondary" :label="t('ui.reset')" @click="$emit('reset')" />
        <Button :label="t('ui.done')" @click="open = false" />
      </template>
    </Drawer>
  </template>
</template>

<style>
.fs-btn.is-on{border-color:var(--cy);color:var(--cy-dd);background:var(--cy-50)}
.fs-body{display:flex;flex-direction:column;gap:14px}
.fs-body .p-select,.fs-body .p-multiselect,.fs-body .p-datepicker,.fs-body .p-inputtext{width:100%;min-width:0}
.fs-body .rq-dates{display:flex;align-items:center;gap:8px}
.fs-body .rq-dates>*{flex:1}
.filter-sheet .p-drawer-footer{display:flex;gap:8px;justify-content:flex-end;padding-bottom:max(12px,env(safe-area-inset-bottom))}
</style>
