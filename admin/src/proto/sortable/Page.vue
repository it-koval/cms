<script setup>
// Prototype group "sortable": pointer-event drag with handle (I15, V3).
import { ref } from 'vue'
import './sortable.css'
import PhotoGrid from './PhotoGrid.vue'
import SortList from './SortList.vue'
import FolderTree from './FolderTree.vue'

const colors = ['#fca5a5', '#fcd34d', '#86efac', '#93c5fd', '#c4b5fd', '#f9a8d4', '#a5f3fc', '#d9f99d']
const photos = colors.map((color, i) => ({ id: `p${i + 1}`, title: `Photo ${i + 1}`, color }))
const sections = Array.from({ length: 12 }, (_, i) => ({ id: `s${i + 1}`, title: `Section ${i + 1}` }))
const folders = [
  { id: 'f1', name: 'Events', children: [{ id: 'f2', name: '2025' }, { id: 'f3', name: '2026' }] },
  { id: 'f4', name: 'Press' },
  { id: 'f5', name: 'Team', children: [{ id: 'f6', name: 'Portraits' }] },
  { id: 'f7', name: 'Archive' },
]
const log = ref({ photos: '', sections: '', tree: '' })
</script>

<template>
  <section>
    <h2>Drag by handle (pointer events)</h2>
    <p>Handle: mouse or finger drag. Keyboard on a focused handle: arrows, Home, End; Escape cancels.</p>
    <h3>Photos (grid)</h3>
    <PhotoGrid :initial="photos" @change="log.photos = $event.join(' ')" />
    <p class="sd-log" data-testid="log-photos">{{ log.photos }}</p>
    <h3>Sections (scrolling list, autoscroll at edges)</h3>
    <SortList :initial="sections" @change="log.sections = $event.join(' ')" />
    <p class="sd-log" data-testid="log-sections">{{ log.sections }}</p>
    <h3>Folder tree (top quarter: before, middle: inside, bottom quarter: after)</h3>
    <FolderTree :initial="folders" @change="log.tree = JSON.stringify($event)" />
    <p class="sd-log" data-testid="log-tree">{{ log.tree }}</p>
  </section>
</template>
