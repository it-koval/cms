<script setup>
// Vertical list demo (sections). Handle = <i class="pi pi-bars">.
import { ref } from 'vue'
import { useSortableList } from './useSortableList.js'

const props = defineProps({ initial: { type: Array, required: true } })
const emit = defineEmits(['change'])
const items = ref(props.initial.map((x) => ({ ...x })))
const scroller = ref(null)
const sort = useSortableList({
  items,
  scrollEl: scroller,
  onChange(next) { items.value = next; emit('change', next.map((x) => x.id)) },
  labelOf: (x) => x.title,
})
</script>

<template>
  <div>
    <div ref="scroller" class="sd-scroll" data-testid="list-scroll">
      <div
        v-for="it in sort.rows.value"
        :key="it.id"
        :ref="sort.setItemRef(it.id)"
        class="sd-row"
        :class="{ 'is-dragging': sort.dragKey.value === it.id }"
        data-sort-item
        :data-id="it.id"
      >
        <button type="button" class="sd-handle" :aria-label="`Reorder ${it.title}`" v-bind="sort.handleProps(it)">
          <i class="pi pi-bars" aria-hidden="true" />
        </button>
        <span>{{ it.title }}</span>
      </div>
    </div>
    <div class="sd-live" aria-live="polite" role="status" data-testid="live">{{ sort.liveMessage.value }}</div>
  </div>
</template>
