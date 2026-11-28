<script setup>
// Prototype P3 (tree): #/__proto/tree. The nine items of SPEC 1.4.2 U1 on PrimeVue Tree (ProtoTree.vue) with pages, records of a collection and a menu, plus the media folder tree (U2).
// What to look at in the browser: see REPORT.md, section «What to check in the browser».
import { computed, nextTick, ref } from 'vue'
import Button from 'primevue/button'
import Tag from 'primevue/tag'
import Message from 'primevue/message'
import { FILES, startDrag } from '@/components/media/mediaDrag.js'
import SortableTree from '@/components/ui/SortableTree.vue'
import ProtoTree from './ProtoTree.vue'
import FolderTreeProto from './FolderTreeProto.vue'
import FolderTreeSortable from './FolderTreeSortable.vue'
import { bigTree, folderRows, menuItems, pageLocked, pageRule, pageTree, recordTree } from './data.js'

/* ---------- viewport and modes ---------- */
const width = ref('full') // full | 375 | 320
const phoneMode = ref('auto') // auto | on | off
const phoneProp = computed(() => (phoneMode.value === 'auto' ? (width.value === 'full' ? null : true) : phoneMode.value === 'on'))
const frameStyle = computed(() => (width.value === 'full' ? {} : { width: `${width.value}px`, maxWidth: '100%' }))
const startClosed = ref(false)
const foldable = ref(true)
const disabled = ref(false)
const treeKey = computed(() => `${startClosed.value}-${foldable.value}`)

/* ---------- the event log: what the screens would send to the server ---------- */
const log = ref([])
const say = (what, text) => { log.value = [{ at: new Date().toLocaleTimeString('en-GB'), what, text }, ...log.value].slice(0, 12) }
const line = (e) => `${e.node ? e.node.title || e.node.label || e.id : e.id}: parent ${e.from.parentId} -> ${e.to.parentId}, index ${e.from.index} -> ${e.to.index}`

/* ---------- pages ---------- */
const pages = ref(pageTree())
const pagesTree = ref(null)
const onPageMove = (e) => { pages.value = e.nodes; say('pages move', line(e)) }

/* ---------- records ---------- */
const records = ref(recordTree())
const onRecordMove = (e) => { records.value = e.nodes; say('records move', line(e)) }

/* ---------- menus ---------- */
const header = ref(menuItems(2))
const footer = ref(menuItems(1))
const onHeaderMove = (e) => { header.value = e.nodes; say('menu header move', line(e)) }
const onFooterMove = (e) => { footer.value = e.nodes; say('menu footer move', line(e)) }

/* ---------- media folders ---------- */
const folders = ref(folderRows.map((f) => ({ ...f })))
const folder = ref('')
const files = ref([{ id: 'a', name: 'cat.jpg' }, { id: 'b', name: 'dog.jpg' }, { id: 'c', name: 'plan.pdf' }])
const onTile = (e, f) => startDrag(e, FILES, [f.id])
const onFolderMove = ({ id, parentId }) => { folders.value = folders.value.map((f) => (f.id === id ? { ...f, parentId } : f)); say('folder move', `${id} -> parent ${parentId}`) }
const onDropFiles = (ids, folderId) => say('drop files', `${ids.join(', ')} -> folder ${folderId}`)
// the В3 variant: folders moved by the handle (useSortableTree), PATCH { parentId, position }
const folders2 = ref(folderRows.map((f) => ({ ...f })))
const folder2 = ref('')
const onFolder2Move = ({ id, parentId, position }) => { say('folder PATCH', `${id} -> parentId ${parentId}, position ${position}`) }
const onFolder2Restore = (rows) => say('folder restore', `${rows.length} folders back in their order`)

/* ---------- 500 nodes ---------- */
const big = ref([])
const bigTools = ref(false)
const bigKey = ref(0)
const bigMs = ref('')
async function drawBig() {
  big.value = []
  bigKey.value++
  await nextTick()
  const t0 = performance.now()
  big.value = bigTree(500, 25)
  await nextTick() // the DOM is patched here (a throttled pane can hold requestAnimationFrame back for a second, so no frame is waited for)
  void document.body.offsetHeight // forces style and layout
  bigMs.value = `500 nodes, tools ${bigTools.value ? 'on (drawn for the row under the pointer)' : 'off'}: DOM + layout ready in ${(performance.now() - t0).toFixed(0)} ms`
}
// baseline for item 9: the old SortableTree on the same 500 nodes (review: numbers in a real browser)
const bigOld = ref([])
const bigOldKey = ref(0)
async function drawBigOld() {
  bigOld.value = []
  bigOldKey.value++
  await nextTick()
  const t0 = performance.now()
  bigOld.value = bigTree(500, 25)
  await nextTick()
  void document.body.offsetHeight // forces style and layout
  bigMs.value = `old SortableTree, 500 nodes: DOM + layout ready in ${(performance.now() - t0).toFixed(0)} ms`
}
const onBigMove = (e) => {
  const t0 = performance.now()
  big.value = e.nodes
  nextTick().then(() => { void document.body.offsetHeight; bigMs.value = `move: DOM + layout ready in ${(performance.now() - t0).toFixed(0)} ms` })
}
</script>

<template>
  <section class="p3">
    <h2>P3 tree: Tree (PrimeVue) in place of SortableTree</h2>
    <div class="p3-bar" role="group" aria-label="Demo controls">
      <span>Width:</span>
      <Button v-for="w in ['full', '375', '320']" :key="w" :label="w === 'full' ? 'Full' : `${w} px`" size="small" :variant="width === w ? undefined : 'outlined'" @click="width = w" />
      <span>Phone mode:</span>
      <Button v-for="m in ['auto', 'on', 'off']" :key="m" :label="m" size="small" :variant="phoneMode === m ? undefined : 'outlined'" @click="phoneMode = m" />
      <label><input v-model="startClosed" type="checkbox"> startClosed</label>
      <label><input v-model="foldable" type="checkbox"> foldable</label>
      <label><input v-model="disabled" type="checkbox"> disabled</label>
    </div>

    <div class="p3-frame" :style="frameStyle">
      <h3>Pages (locked home, rule: an article lives only in News, «Legal» is read-only)</h3>
      <div class="p3-bar">
        <Button label="Expand all" size="small" variant="outlined" @click="pagesTree.expandAll()" />
        <Button label="Collapse all" size="small" variant="outlined" @click="pagesTree.collapseAll()" />
        <Button label="Reveal «Second article»" size="small" variant="outlined" @click="pagesTree.reveal(42)" />
      </div>
      <ProtoTree
        ref="pagesTree" :key="`p${treeKey}`" :nodes="pages" :label="(n) => n.title" :locked="pageLocked" :can-drop="pageRule" :disabled="disabled" :phone="phoneProp"
        :start-closed="startClosed" :foldable="foldable" aria-label="Pages" @move="onPageMove" @invalid="(r) => say('invalid', r)"
      >
        <template #default="{ node }">
          <div class="p3-page">
            <a href="#/__proto/tree" class="p3-title" @click.prevent>{{ node.title }}</a>
            <span class="p3-url">{{ node.url }}</span>
            <Tag v-if="node.status === 'draft'" severity="warn" value="Draft" />
          </div>
        </template>
      </ProtoTree>

      <h3>Records of a collection with tree()</h3>
      <ProtoTree :key="`r${treeKey}`" :nodes="records" :label="(n) => n.title" :disabled="disabled" :phone="phoneProp" :start-closed="startClosed" :foldable="foldable" aria-label="Records" @move="onRecordMove" @invalid="(r) => say('invalid', r)" />

      <h3>Menu «Header» (2 levels, inputs in rows: only the handle drags; no tools, all open)</h3>
      <ProtoTree :nodes="header" id-key="_id" :max-depth="2" :tools="false" :foldable="false" :disabled="disabled" :label="(n) => n.label" aria-label="Header menu" @move="onHeaderMove" @invalid="(r) => say('invalid', r)">
        <template #default="{ node }">
          <div class="p3-menu">
            <input class="p3-input" type="text" :value="node.label" :aria-label="`Name of ${node.label}`" autocomplete="off">
            <input class="p3-input p3-link" type="text" :value="node.link" :aria-label="`Address of ${node.label}`" autocomplete="off">
          </div>
        </template>
      </ProtoTree>
      <h3>Menu «Footer» (1 level)</h3>
      <ProtoTree :nodes="footer" id-key="_id" :max-depth="1" :tools="false" :foldable="false" :disabled="disabled" :label="(n) => n.label" aria-label="Footer menu" @move="onFooterMove" @invalid="(r) => say('invalid', r)">
        <template #default="{ node }">
          <div class="p3-menu"><input class="p3-input" type="text" :value="node.label" :aria-label="`Name of ${node.label}`" autocomplete="off"></div>
        </template>
      </ProtoTree>

      <h3>Media folders (U2): drag the tiles onto a folder, drag a folder onto a folder or «No folder»</h3>
      <div class="p3-tiles">
        <span v-for="f in files" :key="f.id" class="p3-tile" draggable="true" @dragstart="onTile($event, f)">{{ f.name }}</span>
      </div>
      <FolderTreeProto v-model="folder" :folders="folders" :total="10" :unfiled="2" :can-edit="!disabled" @move-folder="onFolderMove" @drop-files="onDropFiles" @invalid="(r) => say('invalid', r)" />
      <p class="p3-hint">Open folder: <b>{{ folder === '' ? 'All files' : folder }}</b></p>

      <h3>Media folders, V3 variant: a folder moves by its handle (mouse, finger, arrows), files still drop on a row</h3>
      <FolderTreeSortable v-model="folder2" :folders="folders2" :total="10" :unfiled="2" :can-edit="!disabled" @move-folder="onFolder2Move" @restore="onFolder2Restore" @drop-files="onDropFiles" />
      <p class="p3-hint">Open folder: <b>{{ folder2 === '' ? 'All files' : folder2 }}</b></p>

      <h3>500 nodes</h3>
      <div class="p3-bar">
        <label><input v-model="bigTools" type="checkbox"> row tools</label>
        <Button label="Draw 500 nodes" size="small" @click="drawBig" />
        <Button label="Draw 500 (old SortableTree)" size="small" variant="outlined" @click="drawBigOld" />
        <span aria-live="polite">{{ bigMs }}</span>
      </div>
      <SortableTree v-if="bigOld.length" :key="`o${bigOldKey}`" :nodes="bigOld" :tools="bigTools" />
      <ProtoTree v-if="big.length" :key="`b${bigKey}`" :nodes="big" :label="(n) => n.title" :tools="bigTools" :phone="phoneProp" aria-label="500 nodes" @move="onBigMove" />
    </div>

    <h3>What the screens would receive</h3>
    <Message v-if="!log.length" severity="secondary" :closable="false">Nothing yet: move something.</Message>
    <ol class="p3-log" aria-live="polite">
      <li v-for="(l, i) in log" :key="i"><b>{{ l.what }}</b> {{ l.text }} <small>{{ l.at }}</small></li>
    </ol>
  </section>
</template>

<style scoped>
.p3 { max-width: 920px; margin: 0 auto; }
.p3 h2 { font-size: 20px; margin: 0 0 8px; }
.p3 h3 { font-size: 15px; margin: 16px 0 6px; }
.p3-bar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 8px; }
.p3-frame { border: 1px dashed var(--p-content-border-color, #ccc); padding: 8px; }
.p3-page { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; }
.p3-title { font-weight: 600; color: var(--p-primary-color); text-decoration: none; }
.p3-url { color: var(--p-text-muted-color); font-size: 13px; }
.p3-menu { display: flex; gap: 6px; }
.p3-input { flex: 1; min-width: 0; height: 40px; font: inherit; font-size: 16px; padding: 0 8px; border: 1px solid var(--p-form-field-border-color, #bbb); border-radius: 6px; }
.p3-link { flex: 1.4; }
.p3-tiles { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 8px; }
.p3-tile { padding: 10px 12px; border: 1px solid var(--p-content-border-color, #ccc); border-radius: 6px; cursor: grab; background: var(--p-content-background, #fff); }
.p3-hint { font-size: 13px; }
.p3-log { padding-left: 20px; font-size: 13px; }
</style>
