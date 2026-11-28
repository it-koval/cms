<script setup>
// Prototype group "table" (P5): MatrixView, PermissionMatrix, AdaptiveTable. Switch the frame width to check 375 / 320 px.
import { ref, computed } from 'vue'
import MatrixProto from './MatrixProto.vue'
import PermissionProto from './PermissionProto.vue'
import AdaptiveProto from './AdaptiveProto.vue'

const width = ref(1000)
const inert = ref(false)
const frame = computed(() => ({ width: `${width.value}px`, maxWidth: '100%', border: '1px dashed #999', padding: '8px', overflow: 'hidden' }))
const phone = computed(() => width.value < 768)
const items = [{ id: 1, title: 'First item', status: 'Published' }, { id: 2, title: 'Second item', status: 'Draft' }, { id: 3, title: 'Third item', status: 'Hidden' }]
</script>

<template>
  <section>
    <h2>table (P5)</h2>
    <p>
      Frame width:
      <button v-for="w in [1000, 768, 375, 320]" :key="w" type="button" @click="width = w">{{ w }}</button>
      <label><input v-model="inert" type="checkbox"> inert matrix</label>
    </p>
    <div :style="frame">
      <h3>MatrixView (6 columns, frozen first column)</h3>
      <MatrixProto :inert="inert" />
      <h3>PermissionMatrix (row groups + expansion)</h3>
      <PermissionProto />
      <h3>AdaptiveTable ({{ phone ? 'cards' : 'table' }})</h3>
      <AdaptiveProto :phone="phone" :items="items" />
    </div>
  </section>
</template>
