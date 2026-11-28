// @vitest-environment jsdom
// P3 / U2 and P-M1: files dropped on a Tree row through the slot, folder rules of SPEC 4.8.2, on the real PrimeVue Tree.
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { FILES } from '@/components/media/mediaDrag.js'
import { flushPromises } from '../flush.js'
import { mountProto } from '../testing.js'
import { folderRows } from './data.js'
import FolderTreeProto from './FolderTreeProto.vue'
import { fakeDataTransfer, fire, layoutRows, Y } from './testkit.js'

let mounted
afterEach(async () => {
  await new Promise((resolve) => setTimeout(resolve, 5))
  mounted?.unmount()
  mounted = null
})

async function mount({ canEdit = true, folders = folderRows } = {}) {
  const log = { files: [], moves: [], invalids: [], selected: [] }
  const model = ref('')
  const Parent = defineComponent({
    setup: () => () => h(FolderTreeProto, {
      folders, total: 10, unfiled: 0, canEdit, modelValue: model.value,
      'onUpdate:modelValue': (v) => { log.selected.push(v); model.value = v },
      'onDrop-files': (ids, folderId) => log.files.push({ ids, folderId }),
      'onMove-folder': (m) => log.moves.push(m),
      onInvalid: (r) => log.invalids.push(r),
    }),
  })
  mounted = await mountProto(Parent)
  await flushPromises()
  layoutRows(mounted.el)
  return { log, root: mounted.el, model }
}
const lab = (root, key) => root.querySelector(`.ft-lab[data-key="${key}"]`)
const cont = (root, key) => lab(root, key).closest('[data-pc-section="nodecontent"]')
const li = (root, key) => lab(root, key).closest('[role="treeitem"]')
const tiles = (ids = ['a', 'b']) => fakeDataTransfer({ [FILES]: JSON.stringify(ids), 'text/plain': '' })

describe('files from the tiles on a row (the slot root takes dragover / dragleave / drop)', () => {
  it('lists «All files», «No folder», then the folders; folders with children start open', async () => {
    const { root } = await mount()
    const keys = [...root.querySelectorAll('.ft-lab')].map((el) => el.dataset.key)
    expect(keys).toEqual(['__all', '__none', 'f1', 'f2', 'f3', 'f4', 'f5'])
    expect(li(root, 'f1').getAttribute('aria-expanded')).toBe('true')
  })

  it('dragover with the tiles: default prevented, dropEffect move, the event does not go on to Tree (Tree would answer «none»)', async () => {
    const { root } = await mount()
    const seen = []
    root.addEventListener('dragover', (e) => seen.push(e.target))
    const dataTransfer = tiles()
    const over = fire(lab(root, 'f4'), 'dragover', { dataTransfer })
    expect(over.defaultPrevented).toBe(true)
    expect(dataTransfer.dropEffect).toBe('move')
    expect(seen).toHaveLength(0) // stopPropagation: neither Tree's row nor Tree's root saw it
    await flushPromises()
    expect(lab(root, 'f4').classList.contains('drop')).toBe(true)
    fire(lab(root, 'f4'), 'dragleave', { dataTransfer })
    await flushPromises()
    expect(lab(root, 'f4').classList.contains('drop')).toBe(false)
  })

  it('drop on a folder emits drop-files(ids, folderId); on «No folder» the folder is null; a nested folder works too', async () => {
    const { log, root } = await mount()
    fire(lab(root, 'f4'), 'drop', { dataTransfer: tiles(['a', 'b']) })
    fire(lab(root, '__none'), 'drop', { dataTransfer: tiles(['c']) })
    fire(lab(root, 'f2'), 'drop', { dataTransfer: tiles(['d']) })
    expect(log.files).toEqual([{ ids: ['a', 'b'], folderId: 'f4' }, { ids: ['c'], folderId: null }, { ids: ['d'], folderId: 'f2' }])
    expect(log.moves).toHaveLength(0)
  })

  it('the label is the whole width of the row: the slot root is the flex:1 child of the node label (CSS checked in the browser demo)', async () => {
    const { root } = await mount()
    expect(lab(root, 'f4').parentElement.classList.contains('ft-label')).toBe(true)
  })

  it('«All files» is not a target: the tiles are left to Tree, which answers dropEffect none', async () => {
    const { log, root } = await mount()
    const dataTransfer = tiles()
    fire(lab(root, '__all'), 'dragover', { dataTransfer })
    fire(lab(root, '__all'), 'drop', { dataTransfer })
    expect(dataTransfer.dropEffect).toBe('none')
    expect(log.files).toHaveLength(0)
  })

  it('without the right to edit nothing is taken (and Tree answers none)', async () => {
    const { log, root } = await mount({ canEdit: false })
    const dataTransfer = tiles()
    fire(lab(root, 'f4'), 'dragover', { dataTransfer })
    fire(lab(root, 'f4'), 'drop', { dataTransfer })
    expect(dataTransfer.dropEffect).toBe('none')
    expect(log.files).toHaveLength(0)
  })

  it('other drags (not the tiles) are not touched by the slot', async () => {
    const { log, root } = await mount()
    const dataTransfer = fakeDataTransfer({ Files: '' }) // a file dragged from the desktop
    fire(lab(root, 'f4'), 'dragover', { dataTransfer })
    fire(lab(root, 'f4'), 'drop', { dataTransfer })
    expect(log.files).toHaveLength(0)
  })

  it('the gap outside the slot (the row itself): Tree answers «none» for the tiles, this is why the slot has to fill the row', async () => {
    const { root } = await mount()
    const dataTransfer = tiles()
    fire(cont(root, 'f4'), 'dragover', { dataTransfer, clientY: Y.inside })
    expect(dataTransfer.dropEffect).toBe('none')
  })
})

describe('folders moved by Tree (validate-drop, first node-drop only, accept() never called)', () => {
  const dragFolder = (root, drag, drop, where, { end = true } = {}) => {
    const dataTransfer = fakeDataTransfer()
    fire(cont(root, drag), 'dragstart', { dataTransfer })
    const over = fire(cont(root, drop), 'dragover', { dataTransfer, clientY: Y[where] })
    fire(cont(root, drop), 'drop', { dataTransfer, clientY: Y[where] })
    if (end) fire(cont(root, drag), 'dragend', { dataTransfer }) // a browser sends no dragend when dragstart was cancelled
    return { over, dataTransfer }
  }

  it('dropPosition 0 on a folder nests it: parentId is the drop key', async () => {
    const { log, root } = await mount()
    dragFolder(root, 'f5', 'f4', 'inside')
    expect(log.moves).toEqual([{ id: 'f5', parentId: 'f4' }])
  })

  it('«No folder» takes a folder at position 0: parentId null', async () => {
    const { log, root } = await mount()
    dragFolder(root, 'f2', '__none', 'inside')
    expect(log.moves).toEqual([{ id: 'f2', parentId: null }])
  })

  it('«No folder» at -1 / 1 is ignored; any folder at -1 / 1 is ignored (no ordering until Q1)', async () => {
    const { log, root } = await mount()
    dragFolder(root, 'f2', '__none', 'before')
    dragFolder(root, 'f2', '__none', 'after')
    dragFolder(root, 'f5', 'f4', 'before')
    dragFolder(root, 'f5', 'f4', 'after')
    expect(log.moves).toHaveLength(0)
  })

  it('«All files» does not take a folder at any position and cannot be dragged', async () => {
    const { log, root } = await mount()
    dragFolder(root, 'f5', '__all', 'inside')
    dragFolder(root, 'f5', '__all', 'before')
    dragFolder(root, 'f5', '__all', 'after')
    expect(log.moves).toHaveLength(0)
    const start = fire(cont(root, '__all'), 'dragstart', { dataTransfer: fakeDataTransfer() })
    const start2 = fire(cont(root, '__none'), 'dragstart', { dataTransfer: fakeDataTransfer() })
    expect(start.defaultPrevented).toBe(true)
    expect(start2.defaultPrevented).toBe(true)
  })

  it('a folder does not go into itself or its own branch (Tree refuses it; our guard is the second line)', async () => {
    const { log, root } = await mount()
    const a = dragFolder(root, 'f1', 'f2', 'inside')
    dragFolder(root, 'f1', 'f1', 'inside')
    expect(a.dataTransfer.dropEffect).toBe('none')
    expect(log.moves).toHaveLength(0)
  })

  it('a folder dropped where it already is does nothing', async () => {
    const { log, root } = await mount()
    dragFolder(root, 'f2', 'f1', 'inside') // f2 is already inside f1
    dragFolder(root, 'f1', '__none', 'inside') // f1 is already at the top
    expect(log.moves).toHaveLength(0)
  })

  it('the cursor over an allowed row is «move», not Tree\'s «copy»', async () => {
    const { root } = await mount()
    const { over, dataTransfer } = dragFolder(root, 'f5', 'f4', 'inside')
    expect(over.defaultPrevented).toBe(true)
    expect(dataTransfer.dropEffect).toBe('move')
  })

  it('without the right to edit: the drag does not start and nothing is sent', async () => {
    const { log, root } = await mount({ canEdit: false })
    const start = fire(cont(root, 'f5'), 'dragstart', { dataTransfer: fakeDataTransfer() })
    expect(start.defaultPrevented).toBe(true)
    dragFolder(root, 'f5', 'f4', 'inside', { end: false })
    expect(log.moves).toHaveLength(0)
  })

  it('a folder is not touched by the FILES handlers: a Tree drag has no tiles type', async () => {
    const { log, root } = await mount()
    dragFolder(root, 'f5', 'f4', 'inside')
    expect(log.files).toHaveLength(0)
  })
})

describe('show, select, open, keyboard (what Tree gives for free)', () => {
  it('a click selects and emits the open folder; a second click on the same folder does not unselect it', async () => {
    const { log, root, model } = await mount()
    cont(root, 'f4').click()
    await flushPromises()
    expect(log.selected.at(-1)).toBe('f4')
    expect(li(root, 'f4').getAttribute('aria-checked')).toBe('true')
    cont(root, 'f4').click()
    await flushPromises()
    expect(model.value).toBe('f4')
    expect(li(root, 'f4').getAttribute('aria-checked')).toBe('true')
    cont(root, '__none').click()
    expect(log.selected.at(-1)).toBe('none')
    cont(root, '__all').click()
    expect(log.selected.at(-1)).toBe('')
  })

  it('the twist opens and folds with a name that follows the state; Enter selects from the keyboard', async () => {
    const { log, root } = await mount()
    const twist = () => li(root, 'f1').querySelector('[data-pc-section="nodetogglebutton"]')
    expect(twist().getAttribute('aria-label')).toBe('Collapse Photos')
    twist().click()
    await flushPromises()
    expect(li(root, 'f1').getAttribute('aria-expanded')).toBe('false')
    expect(twist().getAttribute('aria-label')).toBe('Expand Photos')
    li(root, 'f4').focus()
    fire(li(root, 'f4'), 'keydown', { key: 'Enter', code: 'Enter' })
    await flushPromises()
    expect(log.selected.at(-1)).toBe('f4')
  })
})
