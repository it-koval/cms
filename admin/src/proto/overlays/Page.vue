<script setup>
// Prototype group "overlays" (P2, P8): browser demo for #/__proto/overlays. The checks that can run in jsdom are the *.test.js files next to this page.
// What only a browser can show (look, layout on 375/320 px, real focus ring, touch, --vvh) is here; REPORT.md says what to look at.
import { onBeforeUnmount, onMounted, ref } from 'vue'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import Select from 'primevue/select'
import DatePicker from 'primevue/datepicker'
import Dialog from 'primevue/dialog'
import Drawer from 'primevue/drawer'
import { vp } from '@/utils/viewport.js'
import { OVERLAY_SELECTOR, hasOpenOverlay, overlayCandidates, topCandidate, useLayer } from './overlayStack.js'
import { confirm } from './confirmAdapter.js'
import { toast } from './toastAdapter.js'
import AppOverlaysProto from './AppOverlaysProto.vue'
import ActionMenu from './ActionMenu.vue'
import PopoverSheet from './PopoverSheet.vue'

// --- Dialog with a form (guard: an unsaved name asks before closing, Escape goes through the same function) ---
const formOpen = ref(false)
const name = ref('')
const kind = ref(null)
const when = ref(null)
const kinds = ['Article', 'Event', 'Product', 'Landing page', 'Contact', 'FAQ']
async function closeForm() {
  if (name.value && !(await confirm({ title: 'Discard the changes?', message: 'The name will be lost.', confirmLabel: 'Discard', cancelLabel: 'Keep editing', danger: true }))) return
  formOpen.value = false
}
const formLayer = useLayer({ close: closeForm, initial: '#ov-name', restoreFocus: false, scrollLock: true })

// --- Drawer on the right with an ActionMenu and a PopoverSheet inside ---
const drawerOpen = ref(false)
const drawerLayer = useLayer({ close: () => { drawerOpen.value = false }, scrollLock: true })
const drawerMenu = ref(null)
const drawerSheet = ref(null)

// --- standalone ActionMenu and PopoverSheet ---
const menu = ref(null)
const sheet = ref(null)
const log = ref([])
const say = (text) => { log.value = [text, ...log.value].slice(0, 6) }
const items = [
  { label: 'Settings', command: () => say('Settings') },
  { separator: true },
  { label: 'Delete', class: 'itk-danger', command: async () => { say('Delete asked'); say(`Delete answer: ${await confirm({ title: 'Delete?', danger: true, confirmLabel: 'Delete', cancelLabel: 'Cancel' })}`) } },
]

// --- sidebar (I20): Drawer left, modeless, not dismissable ---
const sidebarOpen = ref(false)
const sidebarLayer = useLayer({ close: () => { sidebarOpen.value = false }, initial: '[aria-current=page]', modeless: true })

// --- layer inspector (P8, live) ---
const layers = ref([])
const width = ref(0)
let timer = null
function refresh() {
  width.value = window.innerWidth
  const top = topCandidate()
  layers.value = overlayCandidates().map((el) => ({ cls: el.className.split(' ')[0], z: parseInt(getComputedStyle(el).zIndex, 10) || 0, top: el === top }))
}
onMounted(() => { refresh(); timer = setInterval(refresh, 400) })
onBeforeUnmount(() => clearInterval(timer))
const pairConfirms = () => {
  confirm({ title: 'First (plain)' }).then((v) => say(`first: ${v}`))
  confirm({ title: 'Second (danger)', danger: true, cancelLabel: 'Stay', confirmLabel: 'Delete' }).then((v) => say(`second: ${v}`))
}
</script>

<template>
  <section class="ov">
    <AppOverlaysProto />
    <h2>Overlays (P2, P8)</h2>
    <p class="ov-note">
      Width {{ width }} px; vp.phone={{ vp.phone }} vp.touch={{ vp.touch }}; hasOpenOverlay()={{ hasOpenOverlay() }}.
      Escape closes exactly the top layer. Open layers: see the inspector at the bottom of the page (class, z-index, top).
    </p>

    <h3>1. Dialog with a form</h3>
    <p class="ov-note">Type a name, press Escape: a confirmation over the Dialog; Escape again closes only the confirmation, the name stays. Select with filter: Escape closes the panel, the second Escape the Dialog.</p>
    <Button label="Open form" @click="formOpen = true" />
    <Dialog :visible="formOpen" header="New page" modal :close-on-escape="false" :block-scroll="true" class="ov-dlg" :style="{ width: '520px' }" v-bind="formLayer.bind" @update:visible="(v) => !v && closeForm()">
      <div class="ov-form">
        <label for="ov-name">Name</label>
        <InputText id="ov-name" v-model="name" fluid />
        <label for="ov-kind">Type</label>
        <Select v-model="kind" input-id="ov-kind" :options="kinds" filter placeholder="Pick a type" fluid />
        <label for="ov-when">Date</label>
        <DatePicker v-model="when" input-id="ov-when" date-format="yy-mm-dd" fluid />
      </div>
      <template #footer>
        <Button label="Cancel" severity="secondary" variant="outlined" @click="closeForm" />
        <Button label="Save" @click="formOpen = false" />
      </template>
    </Dialog>

    <h3>2. Drawer (right) with ActionMenu and PopoverSheet inside</h3>
    <Button label="Open drawer" @click="drawerOpen = true" />
    <Drawer :visible="drawerOpen" position="right" header="History" :style="{ width: 'min(440px,100vw)' }" :close-on-escape="false" :block-scroll="true" class="ov-drawer" v-bind="drawerLayer.bind" @update:visible="(v) => (drawerOpen = v)">
      <div class="ov-row">
        <Button label="More" icon="pi pi-ellipsis-v" severity="secondary" variant="outlined" @click="drawerMenu.toggle($event)" />
        <ActionMenu ref="drawerMenu" :model="items" label="Actions" />
        <Button label="Publish" severity="secondary" variant="outlined" @click="drawerSheet.toggle($event)" />
        <PopoverSheet ref="drawerSheet" header="Publish" initial="[data-initial]" class="ov-pop">
          <div class="ov-form"><InputText aria-label="Note" /><Button label="Publish now" data-initial /></div>
        </PopoverSheet>
      </div>
      <p class="ov-note">Escape order: confirmation over menu or panel over drawer. Focus returns to the button that opened each layer.</p>
    </Drawer>

    <h3>3. ActionMenu and PopoverSheet</h3>
    <div class="ov-row">
      <Button label="Actions" icon="pi pi-ellipsis-h" severity="secondary" variant="outlined" @click="menu.toggle($event)" />
      <ActionMenu ref="menu" :model="items" label="Actions" @show="say('menu show')" @hide="say('menu hide')" />
      <Button label="Filters" icon="pi pi-filter" severity="secondary" variant="outlined" @click="sheet.toggle($event)" />
      <PopoverSheet ref="sheet" header="Filters" initial="[data-initial]" class="ov-pop" @show="say('sheet show')" @hide="say('sheet hide')">
        <div class="ov-form"><InputText aria-label="Search" model-value="filled value" /><Button label="Done" data-initial @click="sheet.hide()" /></div>
      </PopoverSheet>
    </div>
    <p class="ov-note">Below 768 px both are bottom sheets (Drawer .itk-sheet). On a touch device the filled field is not focused: focus goes to “Done”.</p>
    <ul class="ov-log"><li v-for="(l, i) in log" :key="i">{{ l }}</li></ul>

    <h3>4. Confirmations, toasts, tooltip</h3>
    <div class="ov-row">
      <Button label="Confirm" severity="secondary" variant="outlined" @click="confirm({ title: 'Publish?', message: 'The page goes live.', confirmLabel: 'Publish' }).then((v) => say(`confirm: ${v}`))" />
      <Button label="Danger (focus: Cancel)" severity="danger" variant="outlined" @click="confirm({ title: 'Delete?', message: 'This cannot be undone.', confirmLabel: 'Delete', cancelLabel: 'Cancel', danger: true }).then((v) => say(`danger: ${v}`))" />
      <Button label="Two at once" severity="secondary" variant="outlined" @click="pairConfirms" />
      <Button label="Toast" severity="secondary" variant="outlined" @click="toast.show('Saved')" />
      <Button label="Error toast" severity="secondary" variant="outlined" @click="toast.error('Could not save')" />
      <Button label="Undo toast" severity="secondary" variant="outlined" @click="toast.show('Deleted', { undo: () => say('undone'), undoLabel: 'Undo' })" />
      <Button v-tooltip.top="'Tooltip: Escape still closes the layer below'" label="Tooltip" severity="secondary" variant="outlined" />
    </div>

    <h3>5. Sidebar (I20): Drawer left, no mask, not dismissable</h3>
    <div class="ov-editor" :class="{ 'ov-editor-shifted': sidebarOpen }">
      <Button label="Toggle sidebar" severity="secondary" variant="outlined" @click="sidebarOpen = !sidebarOpen" />
      <p class="ov-note">Preview area. Clicking here must not close the sidebar. From 768 px this area is pushed right by the sidebar width. Escape closes the sidebar.</p>
    </div>
    <Drawer :visible="sidebarOpen" position="left" header="Sidebar" :modal="false" :dismissable="false" :close-on-escape="false" :block-scroll="false" class="ov-sidebar" :style="{ width: '280px' }" v-bind="sidebarLayer.bind" @update:visible="(v) => (sidebarOpen = v)">
      <nav class="ov-form"><a href="#/__proto/overlays">Outline</a><a href="#/__proto/overlays" aria-current="page">Library</a><a href="#/__proto/overlays">Form</a></nav>
    </Drawer>

    <h3>6. Scroll lock</h3>
    <p class="ov-note">The block below is tall on purpose: with a Dialog or Drawer open the background must not scroll; after closing it scrolls again.</p>
    <div class="ov-tall">tall block (1200 px)</div>

    <h3>Layer inspector (P8, live)</h3>
    <p class="ov-note">OVERLAY_SELECTOR: <code>{{ OVERLAY_SELECTOR }}</code></p>
    <table class="ov-insp">
      <tr><th>class</th><th>z-index</th><th>top</th></tr>
      <tr v-for="(l, i) in layers" :key="i"><td>{{ l.cls }}</td><td>{{ l.z }}</td><td>{{ l.top ? 'TOP' : '' }}</td></tr>
      <tr v-if="!layers.length"><td colspan="3">no layers</td></tr>
    </table>
  </section>
</template>

<style scoped>
.ov { max-width: 760px; }
.ov h2 { font-size: 22px; margin: 4px 0; }
.ov h3 { font-size: 16px; margin: 14px 0 6px; }
.ov-note { font-size: 13px; margin: 4px 0 8px; color: #555; }
.ov-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.ov-form { display: grid; gap: 8px; }
.ov-log { font-size: 13px; margin: 6px 0; padding-left: 18px; }
.ov-editor { padding: 8px; border: 1px dashed #999; transition: padding-left .15s; }
.ov-tall { height: 1200px; background: linear-gradient(#eef, #fee); border: 1px solid #ccc; padding: 8px; }
.ov-insp { font-size: 13px; border-collapse: collapse; }
.ov-insp th, .ov-insp td { border: 1px solid #ccc; padding: 2px 8px; text-align: left; }
@media (min-width: 768px) {
  .ov-editor-shifted { padding-left: 300px; }
}
</style>

<style>
/* Global on purpose: the roots of Dialog, Drawer, Popover are teleported to body and get no scoped attribute (SPEC 7.2).
   These mimic the future src/styles/prime.css rules for the demo classes only: a sheet from the bottom on a phone, placed by --vvh, --vvt, --vvb. */
@media (max-width: 767px) {
  /* Dialog and Drawer write position:fixed, height:100%, top:0 and align-items INLINE on their mask, and the theme gives the Drawer panel height 100% / 10rem through
     `.p-drawer-right .p-drawer`: a plain rule on the panel or the mask loses. Found in a real browser in review (REPORT overlays): --vvt / --vvh must go on the MASK with !important,
     the panel then just fills it (right) or sits at its bottom (sheet). The old rules on the panel (top, height, bottom) did nothing. */
  .p-dialog-mask:has(> .ov-dlg), .p-drawer-mask:has(> .ov-drawer), .p-drawer-mask:has(> .itk-sheet) { top: var(--vvt, 0) !important; height: var(--vvh, 100dvh) !important; }
  .p-dialog-mask:has(> .ov-dlg) { align-items: flex-end !important; }
  .p-dialog.ov-dlg { width: 100% !important; max-width: none; margin: 0; border-radius: 16px 16px 0 0; max-height: calc(var(--vvh, 100dvh) - 24px - env(safe-area-inset-top)); }
  .p-drawer.ov-drawer { width: 100% !important; }
  .p-drawer.itk-sheet { max-height: calc(var(--vvh, 100dvh) - 48px); border-radius: 16px 16px 0 0; padding-bottom: env(safe-area-inset-bottom); margin: 0 auto; width: calc(100% - 24px) !important; }
  .p-drawer.itk-sheet .p-menu { width: 100%; border: 0; }
  .p-drawer.itk-sheet .p-menu-item-link { min-height: 48px; }
}
.p-drawer-mask:has(> .ov-sidebar) { top: var(--vvt, 0) !important; height: var(--vvh, 100dvh) !important; }
.p-popover.ov-pop, .p-drawer.ov-pop { min-width: 220px; }
</style>
