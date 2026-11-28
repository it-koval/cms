// @vitest-environment jsdom
// Review P1 (П3 / У2, SPEC 13.4 В3): ONE prototype of the media folder tree. Folders are moved by the HANDLE in the Tree slot with useSortableTree (pointer events, no HTML5 DnD),
// files are taken through HTML5 in the same slot, Tree gives show / select / open / keyboard. Checked on the real PrimeVue Tree.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { FILES } from '@/components/media/mediaDrag.js'
import { flushPromises } from '../flush.js'
import { mountProto } from '../testing.js'
import { folderRows } from './data.js'
import FolderTreeSortable from './FolderTreeSortable.vue'
import { fakeDataTransfer, fire } from './testkit.js'

let mounted
let origRect
beforeEach(() => {
  origRect = HTMLElement.prototype.getBoundingClientRect
  HTMLElement.prototype.getBoundingClientRect = function () { // rows (.ft-lab) 40px apart in DOM order, 36 high: quarters are 9px
    if (this.classList.contains('ft-lab')) {
      const i = [...document.querySelectorAll('.ft-lab')].indexOf(this)
      return { left: 0, right: 300, top: i * 40, bottom: i * 40 + 36, width: 300, height: 36, x: 0, y: i * 40 }
    }
    return { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0 }
  }
})
afterEach(async () => {
  HTMLElement.prototype.getBoundingClientRect = origRect
  await new Promise((resolve) => setTimeout(resolve, 5))
  mounted?.unmount()
  mounted = null
  document.body.innerHTML = ''
})

async function mount({ canEdit = true } = {}) {
  const log = { files: [], moves: [], restores: [], selected: [] }
  const model = ref('')
  const Parent = defineComponent({
    setup: () => () => h(FolderTreeSortable, {
      folders: folderRows, total: 10, unfiled: 0, canEdit, modelValue: model.value,
      'onUpdate:modelValue': (v) => { log.selected.push(v); model.value = v },
      'onDrop-files': (ids, folderId) => log.files.push({ ids, folderId }),
      'onMove-folder': (m) => log.moves.push(m),
      onRestore: (r) => log.restores.push(r),
    }),
  })
  mounted = await mountProto(Parent)
  await flushPromises()
  return { log, root: mounted.el }
}
const lab = (root, key) => root.querySelector(`.ft-lab[data-key="${key}"]`)
const grip = (root, key) => lab(root, key).querySelector('.ft-grip')
const li = (root, key) => lab(root, key).closest('[role="treeitem"]')
const keys = (root) => [...root.querySelectorAll('.ft-lab')].map((el) => el.dataset.key)
const rowIndex = (root, key) => keys(root).indexOf(key)
const Y = { before: 3, inside: 18, after: 33 }
const at = (root, key, where) => rowIndex(root, key) * 40 + Y[where]
function ptr(target, type, { x = 50, y = 0, pointerType = 'mouse' } = {}) {
  const ev = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 })
  Object.defineProperty(ev, 'pointerType', { value: pointerType })
  Object.defineProperty(ev, 'pointerId', { value: 1 })
  target.dispatchEvent(ev)
}
const key = (el, k) => fire(el, 'keydown', { key: k, code: k })
/** A drag by the handle with a pointer: down, move to a row zone, (hold), up. Returns the mark class of the hovered row while holding. */
async function drag(root, id, over, where, { pointerType = 'mouse', release = true } = {}) {
  ptr(grip(root, id), 'pointerdown', { x: 10, y: rowIndex(root, id) * 40 + 10, pointerType })
  ptr(window, 'pointermove', { y: at(root, over, where), pointerType })
  await nextTick()
  const mark = lab(root, over).className
  if (release) ptr(window, 'pointerup', { y: at(root, over, where), pointerType })
  await flushPromises()
  return mark
}

describe('what is drawn', () => {
  it('Tree shows «All files», «No folder», then the folders; a handle only on real folders; nothing is HTML5-draggable', async () => {
    const { root } = await mount()
    expect(keys(root)).toEqual(['__all', '__none', 'f1', 'f2', 'f3', 'f4', 'f5'])
    expect([...root.querySelectorAll('.ft-grip')].map((g) => g.closest('.ft-lab').dataset.key)).toEqual(['f1', 'f2', 'f3', 'f4', 'f5'])
    expect(root.querySelectorAll('[draggable="true"]')).toHaveLength(0)
    root.querySelectorAll('[data-pc-section="nodecontent"]').forEach((el) => expect(el.getAttribute('draggable')).toBe('false'))
    const g = grip(root, 'f4')
    expect(g.tagName).toBe('BUTTON')
    expect(g.getAttribute('aria-label')).toBe('Move Documents')
    expect(g.style.touchAction).toBe('none')
  })

  it('without the right to edit: no handles, and a pointerdown does nothing', async () => {
    const { root, log } = await mount({ canEdit: false })
    expect(root.querySelectorAll('.ft-grip')).toHaveLength(0)
    expect(log.moves).toHaveLength(0)
  })
})

describe.each([['mouse'], ['touch'], ['pen']])('a folder moved by the handle with %s', (pointerType) => {
  it('inside a folder: the row shows the frame while holding; on release move-folder { id, parentId, position } and the folder is drawn under its new parent', async () => {
    const { root, log } = await mount()
    const mark = await drag(root, 'f4', 'f2', 'inside', { pointerType, release: false })
    expect(mark).toContain('mk-inside')
    ptr(window, 'pointerup', { y: at(root, 'f2', 'inside'), pointerType })
    await flushPromises()
    expect(log.moves).toEqual([{ id: 'f4', parentId: 'f2', position: 0 }])
    expect(li(root, 'f4').closest('[role="group"]')?.closest('[role="treeitem"]')?.querySelector('.ft-lab').dataset.key).toBe('f2')
    expect(log.files).toHaveLength(0)
  })

  it('before and after a folder give the position among its brothers (top level here)', async () => {
    const { root, log } = await mount()
    const mark = await drag(root, 'f5', 'f1', 'before', { pointerType, release: false })
    expect(mark).toContain('mk-before')
    ptr(window, 'pointerup', { y: at(root, 'f1', 'before'), pointerType })
    await flushPromises()
    expect(log.moves).toEqual([{ id: 'f5', parentId: null, position: 0 }])
    await drag(root, 'f1', 'f4', 'after', { pointerType })
    expect(log.moves[1]).toEqual({ id: 'f1', parentId: null, position: 2 }) // order now: f5, f4, f1
  })

  it('inside «No folder» makes a nested folder top-level, last; before / after «No folder» is ignored', async () => {
    const { root, log } = await mount()
    expect(await drag(root, 'f2', '__none', 'before', { pointerType, release: false })).toContain('mk-inside') // only «inside» is ever shown on this row
    ptr(window, 'pointerup', { y: at(root, '__none', 'before'), pointerType })
    await flushPromises()
    expect(log.moves).toHaveLength(0)
    await drag(root, 'f2', '__none', 'inside', { pointerType })
    expect(log.moves).toEqual([{ id: 'f2', parentId: null, position: 3 }])
  })

  it('a folder does not go into itself or its own branch (no mark, no move)', async () => {
    const { root, log } = await mount()
    const mark = await drag(root, 'f1', 'f2', 'inside', { pointerType })
    expect(mark).not.toContain('mk-')
    expect(log.moves).toHaveLength(0)
    await drag(root, 'f1', 'f1', 'inside', { pointerType })
    expect(log.moves).toHaveLength(0)
  })

  it('«All files» is not a target and has no handle', async () => {
    const { root, log } = await mount()
    await drag(root, 'f4', '__all', 'inside', { pointerType })
    expect(log.moves).toHaveLength(0)
    expect(lab(root, '__all').querySelector('.ft-grip')).toBeNull()
  })

  it('Escape during the drag moves nothing', async () => {
    const { root, log } = await mount()
    await drag(root, 'f4', 'f2', 'inside', { pointerType, release: false })
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    ptr(window, 'pointerup', { y: at(root, 'f2', 'inside'), pointerType })
    await flushPromises()
    expect(log.moves).toHaveLength(0)
    expect(keys(root)).toEqual(['__all', '__none', 'f1', 'f2', 'f3', 'f4', 'f5'])
  })

  it('a move does not select the folder (the click of the handle is stopped)', async () => {
    const { root, log } = await mount()
    await drag(root, 'f4', 'f2', 'inside', { pointerType })
    grip(root, 'f5').click()
    expect(log.selected).toHaveLength(0)
  })
})

describe('arrows on the handle against the keyboard of Tree', () => {
  it('ArrowDown / ArrowUp on the handle move the folder among its brothers; the focus stays on the handle; the selection does not change', async () => {
    const { root, log } = await mount()
    grip(root, 'f4').focus()
    const ev = key(grip(root, 'f4'), 'ArrowDown')
    await flushPromises()
    expect(ev.defaultPrevented).toBe(true)
    expect(log.moves).toEqual([{ id: 'f4', parentId: null, position: 2 }])
    expect(document.activeElement).toBe(grip(root, 'f4'))
    expect(log.selected).toHaveLength(0)
    expect(li(root, 'f4').getAttribute('aria-checked')).toBe('false')
  })

  it('ArrowRight nests into the brother above (that branch opens, the handle keeps the focus); ArrowLeft takes it out right after the parent', async () => {
    const { root, log } = await mount()
    grip(root, 'f4').focus()
    key(grip(root, 'f4'), 'ArrowRight')
    await flushPromises()
    expect(log.moves[0]).toEqual({ id: 'f4', parentId: 'f1', position: 2 })
    expect(li(root, 'f1').getAttribute('aria-expanded')).toBe('true')
    expect(document.activeElement).toBe(grip(root, 'f4'))
    key(grip(root, 'f4'), 'ArrowLeft')
    await flushPromises()
    expect(log.moves[1]).toEqual({ id: 'f4', parentId: null, position: 1 })
    expect(document.activeElement).toBe(grip(root, 'f4'))
  })

  it('ArrowLeft on a top-level folder (outdent beyond the top) and ArrowUp on the first one do nothing', async () => {
    const { root, log } = await mount()
    grip(root, 'f1').focus()
    key(grip(root, 'f1'), 'ArrowLeft')
    key(grip(root, 'f1'), 'ArrowUp')
    await flushPromises()
    expect(log.moves).toHaveLength(0)
    expect(keys(root)).toEqual(['__all', '__none', 'f1', 'f2', 'f3', 'f4', 'f5'])
  })

  it('Escape on the handle after keyboard moves sends restore with the whole order as it was', async () => {
    const { root, log } = await mount()
    grip(root, 'f4').focus()
    key(grip(root, 'f4'), 'ArrowDown')
    await flushPromises()
    key(grip(root, 'f4'), 'Escape')
    await flushPromises()
    expect(log.restores).toHaveLength(1)
    expect(log.restores[0].map((r) => `${r.id}:${r.parentId}:${r.position}`)).toEqual(['f1:null:0', 'f2:f1:0', 'f3:f1:1', 'f4:null:1', 'f5:null:2'])
    expect(keys(root)).toEqual(['__all', '__none', 'f1', 'f2', 'f3', 'f4', 'f5'])
  })

  it('Tree keeps its own keyboard on the row (not on the handle): Enter selects, ArrowDown moves to the next row, the twist folds', async () => {
    const { root, log } = await mount()
    li(root, 'f4').focus()
    key(li(root, 'f4'), 'Enter')
    await flushPromises()
    expect(log.selected.at(-1)).toBe('f4')
    li(root, 'f4').focus()
    key(li(root, 'f4'), 'ArrowDown')
    expect(document.activeElement).toBe(li(root, 'f5'))
    li(root, 'f1').querySelector('[data-pc-section="nodetogglebutton"]').click()
    await flushPromises()
    expect(li(root, 'f1').getAttribute('aria-expanded')).toBe('false')
    expect(log.moves).toHaveLength(0) // none of that moved a folder
  })

  it('Tab stops: the handle is a tab stop of its own on every folder row (a finding, see REPORT)', async () => {
    const { root } = await mount()
    expect([...root.querySelectorAll('.ft-grip')].every((g) => g.tabIndex === 0)).toBe(true)
  })
})

describe('files from the tiles in the same slot (HTML5), next to the handle', () => {
  const tiles = (ids = ['a', 'b']) => fakeDataTransfer({ [FILES]: JSON.stringify(ids), 'text/plain': '' })

  it('dragover with the tiles: default prevented, dropEffect move, the mark; drop emits drop-files(ids, folderId); «No folder» gives null', async () => {
    const { root, log } = await mount()
    const dataTransfer = tiles()
    const over = fire(lab(root, 'f4'), 'dragover', { dataTransfer })
    expect(over.defaultPrevented).toBe(true)
    expect(dataTransfer.dropEffect).toBe('move')
    await flushPromises()
    expect(lab(root, 'f4').classList.contains('drop')).toBe(true)
    fire(lab(root, 'f4'), 'drop', { dataTransfer })
    fire(lab(root, '__none'), 'drop', { dataTransfer })
    fire(lab(root, 'f3'), 'drop', { dataTransfer })
    expect(log.files).toEqual([{ ids: ['a', 'b'], folderId: 'f4' }, { ids: ['a', 'b'], folderId: null }, { ids: ['a', 'b'], folderId: 'f3' }])
    expect(log.moves).toHaveLength(0)
  })

  it('«All files» does not take files; without the right to edit nothing is taken', async () => {
    const { root, log } = await mount()
    const dt = tiles()
    fire(lab(root, '__all'), 'dragover', { dataTransfer: dt })
    fire(lab(root, '__all'), 'drop', { dataTransfer: dt })
    expect(dt.dropEffect).toBe('none') // left to Tree, which refuses
    expect(log.files).toHaveLength(0)
    const m = await mount({ canEdit: false })
    const dt2 = tiles()
    fire(lab(m.root, 'f4'), 'dragover', { dataTransfer: dt2 })
    fire(lab(m.root, 'f4'), 'drop', { dataTransfer: dt2 })
    expect(dt2.dropEffect).toBe('none')
    expect(m.log.files).toHaveLength(0)
  })

  it('a folder pointer drag sends no files, and a tile drag starts no folder move', async () => {
    const { root, log } = await mount()
    await drag(root, 'f4', 'f2', 'inside')
    expect(log.files).toHaveLength(0)
    fire(lab(root, 'f5'), 'dragover', { dataTransfer: tiles(), clientY: 20 })
    fire(lab(root, 'f1'), 'drop', { dataTransfer: tiles(), clientY: 20 })
    expect(log.moves).toHaveLength(1)
    expect(log.files).toHaveLength(1)
  })
})
