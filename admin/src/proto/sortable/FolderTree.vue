<script setup>
// Folder tree demo: before / after / inside by pointer position over the row.
import { ref } from 'vue'
import { useSortableTree } from './useSortableList.js'

const props = defineProps({ initial: { type: Array, required: true } })
const emit = defineEmits(['change'])
const tree = ref(JSON.parse(JSON.stringify(props.initial)))
const scroller = ref(null)
const sort = useSortableTree({
  tree,
  scrollEl: scroller,
  onChange(next, move) { tree.value = next; emit('change', move) },
})
</script>

<template>
  <div>
    <div ref="scroller" class="sd-scroll" data-testid="tree-scroll">
      <div
        v-for="r in sort.rows.value"
        :key="r.node.id"
        :ref="sort.setItemRef(r.node.id)"
        class="sd-row"
        :class="{
          'is-dragging': sort.dragId.value === r.node.id,
          inside: sort.drop.value?.id === r.node.id && sort.drop.value.zone === 'inside',
        }"
        :style="{ marginLeft: r.depth * 20 + 'px' }"
        data-sort-item
        :data-id="r.node.id"
      >
        <span v-if="sort.drop.value?.id === r.node.id && sort.drop.value.zone !== 'inside'" class="sd-line" :class="sort.drop.value.zone" data-testid="drop-line" />
        <button type="button" class="sd-handle" :aria-label="`Reorder ${r.node.name}`" v-bind="sort.handleProps(r.node)">
          <i class="pi pi-bars" aria-hidden="true" />
        </button>
        <i class="pi pi-folder" aria-hidden="true" />
        <span>{{ r.node.name }}</span>
      </div>
    </div>
    <div class="sd-live" aria-live="polite" role="status" data-testid="live">{{ sort.liveMessage.value }}</div>
  </div>
</template>
