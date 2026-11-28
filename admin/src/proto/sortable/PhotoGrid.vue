<script setup>
// Two-dimensional wrapping grid demo (photos).
import { ref } from 'vue'
import { useSortableList } from './useSortableList.js'

const props = defineProps({ initial: { type: Array, required: true } })
const emit = defineEmits(['change'])
const items = ref(props.initial.map((x) => ({ ...x })))
const sort = useSortableList({
  items,
  onChange(next) { items.value = next; emit('change', next.map((x) => x.id)) },
  labelOf: (x) => x.title,
})
</script>

<template>
  <div>
    <div class="sd-grid" data-testid="photo-grid">
      <div
        v-for="it in sort.rows.value"
        :key="it.id"
        :ref="sort.setItemRef(it.id)"
        class="sd-photo"
        :class="{ 'is-dragging': sort.dragKey.value === it.id }"
        data-sort-item
        :data-id="it.id"
      >
        <div class="sd-photo-img" :style="{ background: it.color }">{{ it.title }}</div>
        <div class="sd-photo-bar">
          <button type="button" class="sd-handle" :aria-label="`Reorder ${it.title}`" v-bind="sort.handleProps(it)">
            <i class="pi pi-bars" aria-hidden="true" />
          </button>
          <span>{{ items.findIndex((x) => x.id === it.id) + 1 }}</span>
        </div>
      </div>
    </div>
    <div class="sd-live" aria-live="polite" role="status" data-testid="live">{{ sort.liveMessage.value }}</div>
  </div>
</template>
