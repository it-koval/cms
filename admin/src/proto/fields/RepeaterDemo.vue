<script setup>
// Accordion as the repeater (SPEC 4.5.2 №18, У4): single open item, actions outside the header, lazy content, readonly = all open.
// Shared by Page.vue, accordion.test.js and repeaterSort.test.js. Reordering is the И15 handle (SPEC 13.3): useSortableList from ../sortable (pointer events, arrows on the handle, Escape),
// the handle sits left of AccordionHeader as its own <button>, NOT inside the header, so the arrows of Accordion (header keys) never see it. Emits `reorder` with the new array.
import Accordion from 'primevue/accordion'
import AccordionPanel from 'primevue/accordionpanel'
import AccordionHeader from 'primevue/accordionheader'
import AccordionContent from 'primevue/accordioncontent'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import { computed, ref } from 'vue'
import { useSortableList } from '../sortable/useSortableList.js'

const props = defineProps({
  items: { type: Array, required: true }, // [{ _id, title }]
  modelValue: { default: null }, // open id (single) -- ignored in readonly
  readonly: { type: Boolean, default: false },
  nested: { type: Boolean, default: false },
})
const emit = defineEmits(['update:modelValue', 'remove', 'reorder', 'add'])
const sort = useSortableList({ items: () => props.items, keyOf: (x) => x._id, labelOf: (x) => x.title, onChange: (next) => emit('reorder', next) })

const allIds = computed(() => props.items.map((i) => i._id))
// readonly: the prop is a fresh array on every event, so Accordion's internal d_value (which it mutates itself) is overwritten again
const roValue = ref(allIds.value)
function onValue(v) {
  if (props.readonly) { roValue.value = [...allIds.value]; return }
  emit('update:modelValue', v)
}
const value = computed(() => (props.readonly ? roValue.value : props.modelValue))
</script>

<template>
  <div class="rep" role="group" :aria-label="'Repeater'">
    <Accordion :value="value" :multiple="readonly" lazy @update:value="onValue">
      <AccordionPanel v-for="it in sort.rows.value" :key="it._id" :value="it._id">
        <div :ref="sort.setItemRef(it._id)" :class="['rep-h', { 'is-dragging': sort.dragKey.value === it._id }]" :data-rep-row="it._id" data-sort-item>
          <button type="button" class="rep-grip" :aria-label="`Reorder ${it.title}`" v-bind="sort.handleProps(it)"><i class="pi pi-bars" aria-hidden="true" /></button>
          <AccordionHeader class="rep-tx">{{ it.title }}</AccordionHeader>
          <span class="acts">
            <Button type="button" size="small" severity="secondary" variant="text" :aria-label="`Remove ${it.title}`" @click="emit('remove', it._id)"><template #icon><i class="pi pi-trash" /></template></Button>
          </span>
        </div>
        <AccordionContent>
          <InputText :id="`rep_${it._id}_t`" data-focus-target :model-value="it.title" fluid :aria-label="`Title ${it.title}`" @update:model-value="(v) => (it.title = v)" />
          <slot name="inner" :item="it" />
        </AccordionContent>
      </AccordionPanel>
    </Accordion>
    <Button type="button" size="small" severity="secondary" variant="outlined" data-focus-target label="Add item" @click="emit('add')"><template #icon><i class="pi pi-plus" /></template></Button>
    <div class="rep-live" role="status" aria-live="polite" data-testid="rep-live">{{ sort.liveMessage.value }}</div>
  </div>
</template>

<style scoped>
.rep-h { display: flex; align-items: center; gap: 4px; }
.rep-tx { flex: 1; min-width: 0; }
.acts { display: inline-flex; flex: none; }
.rep-grip { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 44px; min-height: 44px; border: 0; background: transparent; color: var(--p-text-muted-color); border-radius: 6px; padding: 0; }
.rep-grip:focus-visible { outline: 2px solid var(--p-primary-color); outline-offset: 1px; }
.rep-h.is-dragging { opacity: .55; }
.rep-live { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
</style>
