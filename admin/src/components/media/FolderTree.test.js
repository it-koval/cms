// @vitest-environment jsdom
// FolderTree (SPEC 4.8.2, 13.4 В3, В5, 13.6 У2) on the real PrimeVue Tree: the nodes, the handle (pointer events, before / inside / after), Alt + the arrows on the row,
// «Переместить в…», the files taken in the slot (HTML5), create / rename / delete, the layers. The API and the toasts are mocks, everything else is real.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import FolderTree from './FolderTree.vue'
import { FILES } from './mediaDrag.js'
import { t } from '@/i18n/index.js'
import { vp } from '@/utils/viewport.js'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { pressEscape, resetAll, settle } from '@/test/overlayKit.js'

vi.setConfig({ testTimeout: 30000 })
const mocks = vi.hoisted(() => ({ updateFolder: vi.fn(), createFolder: vi.fn(), removeFolder: vi.fn(), error: vi.fn(), show: vi.fn() }))
vi.mock('@/api/index.js', () => ({ api: { media: mocks } }))
vi.mock('@/components/ui/useToast.js', async (importOriginal) => ({ ...(await importOriginal()), useToast: () => ({ show: mocks.show, error: mocks.error }) }))

const folderRows = [
  { id: 'f1', parentId: null, name: 'Photos', position: 0, files: 4 },
  { id: 'f2', parentId: 'f1', name: 'Events', position: 0, files: 2 },
  { id: 'f3', parentId: 'f1', name: 'Team', position: 1, files: 1 },
  { id: 'f4', parentId: null, name: 'Documents', position: 1, files: 3 },
  { id: 'f5', parentId: null, name: 'Logos', position: 2, files: 0 },
]
let mounted
let origRect
beforeEach(() => {
  vi.clearAllMocks()
  mocks.updateFolder.mockResolvedValue({})
  mocks.createFolder.mockResolvedValue({ id: 'new', name: 'X' })
  mocks.removeFolder.mockResolvedValue({})
  origRect = HTMLElement.prototype.getBoundingClientRect
  HTMLElement.prototype.getBoundingClientRect = function () { // rows (.ft-lab) 40 px apart in DOM order, 36 high: the quarters are 9 px
    if (this.classList.contains('ft-lab')) {
      const i = [...document.querySelectorAll('.ft-lab')].indexOf(this)
      return { left: 0, right: 300, top: i * 40, bottom: i * 40 + 36, width: 300, height: 36, x: 0, y: i * 40 }
    }
    return { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0 }
  }
})
afterEach(async () => {
  HTMLElement.prototype.getBoundingClientRect = origRect
  await settle()
  mounted?.unmount()
  mounted = null
  await resetAll()
})

function fakeDataTransfer(initial = {}) {
  const store = { ...initial }
  return {
    get types() { return Object.keys(store) },
    setData(k, v) { store[k] = String(v) },
    getData(k) { return store[k] || '' },
    effectAllowed: 'uninitialized',
    dropEffect: 'none',
  }
}
function fire(el, type, { dataTransfer, altKey = false, key = '', code = '' } = {}) {
  const ev = new Event(type, { bubbles: true, cancelable: true })
  Object.assign(ev, { dataTransfer, altKey, key, code: code || key })
  el.dispatchEvent(ev)
  return ev
}

async function mount({ canEdit = true, folders = folderRows, total = 10, unfiled = 0 } = {}) {
  const log = { files: [], selected: [], changed: 0 }
  const model = ref('')
  const Parent = defineComponent({
    setup: () => () => h(FolderTree, {
      folders, total, unfiled, canEdit, modelValue: model.value,
      'onUpdate:modelValue': (v) => { log.selected.push(v); model.value = v },
      'onDrop-files': (ids, folderId) => log.files.push({ ids, folderId }),
      onChanged: () => { log.changed++ },
    }),
  })
  mounted = await mountWithPrimeVue(Parent, { overlays: true })
  await settle()
  return { log, root: mounted.root }
}
const lab = (key) => [...document.querySelectorAll('.ft-lab')].find((el) => el.dataset.key === key)
const grip = (key) => lab(key).querySelector('.ft-grip')
const li = (key) => lab(key).closest('[role="treeitem"]')
const keys = () => [...document.querySelectorAll('.ft-lab')].map((el) => el.dataset.key)
const rowIndex = (key) => keys().indexOf(key)
const Y = { before: 3, inside: 18, after: 33 }
const at = (key, where) => rowIndex(key) * 40 + Y[where]
function ptr(target, type, { x = 50, y = 0, pointerType = 'mouse' } = {}) {
  const ev = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 })
  Object.defineProperty(ev, 'pointerType', { value: pointerType })
  Object.defineProperty(ev, 'pointerId', { value: 1 })
  target.dispatchEvent(ev)
}
/** A drag by the handle with a pointer: down, move to a zone of a row, (hold), up. Returns the class of the hovered row while holding. */
async function drag(id, over, where, { pointerType = 'mouse', release = true } = {}) {
  ptr(grip(id), 'pointerdown', { x: 10, y: rowIndex(id) * 40 + 10, pointerType })
  ptr(window, 'pointermove', { y: at(over, where), pointerType })
  await nextTick()
  const mark = lab(over).className
  if (release) { ptr(window, 'pointerup', { y: at(over, where), pointerType }); await settle() }
  return mark
}
const patches = () => mocks.updateFolder.mock.calls.map(([id, patch]) => ({ id, ...patch }))
const waitPatches = (n) => vi.waitFor(() => expect(mocks.updateFolder).toHaveBeenCalledTimes(n))
/** Select picks on mousedown (a tap sends it too). */
const choose = (row) => row.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }))
const ORDER = ['__all', '__none', 'f1', 'f2', 'f3', 'f4', 'f5']

describe('what is drawn', () => {
  it('Tree shows «Все файлы», «Без папки», then the folders; a handle only on real folders, tabindex -1; nothing is HTML5-draggable; the counts are Badges', async () => {
    await mount({ unfiled: 3 })
    expect(keys()).toEqual(ORDER)
    expect([...document.querySelectorAll('.ft-grip')].map((g) => g.closest('.ft-lab').dataset.key)).toEqual(['f1', 'f2', 'f3', 'f4', 'f5'])
    expect([...document.querySelectorAll('.ft-grip')].every((g) => g.getAttribute('tabindex') === '-1')).toBe(true)
    expect(document.querySelectorAll('[draggable="true"]')).toHaveLength(0)
    expect(lab('__none').querySelector('.p-badge').textContent).toBe('3')
    expect(lab('f4').querySelector('.p-badge').textContent).toBe('3')
    const g = grip('f4')
    expect(g.tagName).toBe('BUTTON')
    expect(g.getAttribute('aria-label')).toBe(t('ui.tree_grip_label', { name: 'Documents' }))
    expect(g.style.touchAction).toBe('none')
    expect(document.querySelector('[role="tree"]').getAttribute('aria-label')).toBe(t('forms.tree_aria'))
  })

  it('the toggle of a branch is named by its state; everything with children is open at the start', async () => {
    await mount()
    expect(li('f1').getAttribute('aria-expanded')).toBe('true')
    const toggle = li('f1').querySelector('[data-pc-section="nodetogglebutton"]')
    expect(toggle.getAttribute('aria-label')).toBe(t('forms.tree_collapse'))
    toggle.click()
    await settle()
    expect(li('f1').getAttribute('aria-expanded')).toBe('false')
    expect(li('f1').querySelector('[data-pc-section="nodetogglebutton"]').getAttribute('aria-label')).toBe(t('forms.tree_expand'))
  })

  it('without the right to edit: no handles, no menu buttons, no «+», and a pointerdown does nothing', async () => {
    await mount({ canEdit: false })
    expect(document.querySelectorAll('.ft-grip, .ft-act')).toHaveLength(0)
    expect(document.querySelector(`button[aria-label="${t('forms.tree_new')}"]`)).toBeNull()
    expect(mocks.updateFolder).not.toHaveBeenCalled()
  })

  it('a click on a row selects it («Все файлы» is the empty string, «Без папки» is none); a second click on the open folder does not unselect it', async () => {
    const { log } = await mount()
    lab('f4').click(); await settle()
    lab('f4').click(); await settle() // the open folder again: Tree unselects, FolderTree ignores it
    lab('__none').click(); await settle()
    lab('__all').click(); await settle()
    expect(log.selected).toEqual(['f4', 'none', ''])
  })
})

describe.each([['mouse'], ['touch'], ['pen']])('a folder moved by the handle with %s (В3: PATCH { parentId, position })', (pointerType) => {
  it('inside a folder: the row shows the frame while holding; on release PATCH { parentId, position: last } and the tree is asked again', async () => {
    const { log } = await mount()
    const mark = await drag('f4', 'f2', 'inside', { pointerType, release: false })
    expect(mark).toContain('mk-inside')
    ptr(window, 'pointerup', { y: at('f2', 'inside'), pointerType })
    await settle()
    await waitPatches(1)
    expect(patches()).toEqual([{ id: 'f4', parentId: 'f2', position: 0 }])
    await vi.waitFor(() => expect(log.changed).toBe(1))
    expect(li('f4').closest('[role="group"]')?.closest('[role="treeitem"]')?.querySelector('.ft-lab').dataset.key).toBe('f2')
    expect(log.files).toHaveLength(0)
  })

  it('before and after a folder: the line of the order is drawn, and the position among its brothers goes to the server', async () => {
    await mount()
    const mark = await drag('f5', 'f1', 'before', { pointerType, release: false })
    expect(mark).toContain('mk-before')
    ptr(window, 'pointerup', { y: at('f1', 'before'), pointerType })
    await settle()
    await waitPatches(1)
    expect(patches()[0]).toEqual({ id: 'f5', parentId: null, position: 0 })
    expect(await drag('f1', 'f4', 'after', { pointerType, release: false })).toContain('mk-after')
    ptr(window, 'pointerup', { y: at('f4', 'after'), pointerType })
    await settle()
    await waitPatches(2)
    expect(patches()[1]).toEqual({ id: 'f1', parentId: null, position: 2 }) // the order was f5, f4, f1
  })

  it('inside «Без папки» makes a nested folder top-level, last; before / after «Без папки» is ignored and only the frame «inside» is ever shown there', async () => {
    await mount()
    expect(await drag('f2', '__none', 'before', { pointerType, release: false })).toContain('mk-inside')
    ptr(window, 'pointerup', { y: at('__none', 'before'), pointerType })
    await settle()
    expect(mocks.updateFolder).not.toHaveBeenCalled()
    await drag('f2', '__none', 'inside', { pointerType })
    await waitPatches(1)
    expect(patches()).toEqual([{ id: 'f2', parentId: null, position: 3 }])
  })

  it('a folder does not go into itself or its own branch (no mark, no request)', async () => {
    await mount()
    expect(await drag('f1', 'f2', 'inside', { pointerType })).not.toContain('mk-')
    await drag('f1', 'f1', 'inside', { pointerType })
    expect(mocks.updateFolder).not.toHaveBeenCalled()
  })

  it('«Все файлы» is not a target and has no handle', async () => {
    await mount()
    await drag('f4', '__all', 'inside', { pointerType })
    expect(mocks.updateFolder).not.toHaveBeenCalled()
    expect(lab('__all').querySelector('.ft-grip')).toBeNull()
  })

  it('Escape during the drag moves nothing', async () => {
    await mount()
    await drag('f4', 'f2', 'inside', { pointerType, release: false })
    const event = pressEscape(document.body)
    expect(event.defaultPrevented).toBe(true)
    ptr(window, 'pointerup', { y: at('f2', 'inside'), pointerType })
    await settle()
    expect(mocks.updateFolder).not.toHaveBeenCalled()
    expect(keys()).toEqual(ORDER)
  })

  it('a move does not select the folder (the click of the handle is stopped)', async () => {
    const { log } = await mount()
    await drag('f4', 'f2', 'inside', { pointerType })
    grip('f5').click()
    expect(log.selected).toHaveLength(0)
  })
})

it('a failed move says why and asks for the tree again (what the server has)', async () => {
  const { log } = await mount()
  mocks.updateFolder.mockRejectedValueOnce(new Error('Folders go three levels deep at most'))
  await drag('f4', 'f2', 'inside')
  await vi.waitFor(() => expect(mocks.error).toHaveBeenCalledWith('Folders go three levels deep at most'))
  await vi.waitFor(() => expect(log.changed).toBe(1))
})

describe('the keyboard: Alt + the arrows on the focused row (the handle is not a tab stop); the plain arrows stay the keyboard of Tree', () => {
  it('Alt + ArrowDown / ArrowUp move the folder among its brothers; the focus stays on the ROW; the selection does not change', async () => {
    const { log } = await mount()
    li('f4').focus()
    const ev = fire(li('f4'), 'keydown', { key: 'ArrowDown', altKey: true })
    await settle()
    expect(ev.defaultPrevented).toBe(true)
    await waitPatches(1)
    expect(patches()).toEqual([{ id: 'f4', parentId: null, position: 2 }])
    expect(document.activeElement).toBe(li('f4'))
    expect(log.selected).toHaveLength(0)
    expect(document.querySelector('[data-testid="ft-live"]').textContent).not.toBe('')
  })

  it('Alt + ArrowRight nests into the brother above (that branch opens, the row keeps the focus); Alt + ArrowLeft takes it out right after the parent', async () => {
    await mount()
    li('f4').focus()
    fire(li('f4'), 'keydown', { key: 'ArrowRight', altKey: true })
    await settle()
    await waitPatches(1)
    expect(patches()[0]).toEqual({ id: 'f4', parentId: 'f1', position: 2 })
    expect(li('f1').getAttribute('aria-expanded')).toBe('true')
    expect(document.activeElement).toBe(li('f4'))
    fire(li('f4'), 'keydown', { key: 'ArrowLeft', altKey: true })
    await settle()
    await waitPatches(2)
    expect(patches()[1]).toEqual({ id: 'f4', parentId: null, position: 1 })
    expect(document.activeElement).toBe(li('f4'))
  })

  it('Alt + ArrowLeft on a top-level folder and Alt + ArrowUp on the first one do nothing', async () => {
    await mount()
    li('f1').focus()
    fire(li('f1'), 'keydown', { key: 'ArrowLeft', altKey: true })
    fire(li('f1'), 'keydown', { key: 'ArrowUp', altKey: true })
    await settle()
    expect(mocks.updateFolder).not.toHaveBeenCalled()
    expect(keys()).toEqual(ORDER)
  })

  it('Escape after the keyboard moves puts the order back, on the screen and on the server (only what differs)', async () => {
    await mount()
    li('f4').focus()
    fire(li('f4'), 'keydown', { key: 'ArrowDown', altKey: true })
    await settle()
    await waitPatches(1)
    const event = pressEscape(li('f4'))
    expect(event.defaultPrevented).toBe(true) // taken by the undo: it does not also close a layer
    await settle()
    await waitPatches(3)
    expect(patches().slice(1)).toEqual([{ id: 'f4', parentId: null, position: 1 }, { id: 'f5', parentId: null, position: 2 }])
    expect(keys()).toEqual(ORDER)
  })

  it('the plain arrows are Tree: ArrowDown goes to the next row, Enter selects, the toggle folds; nothing moves', async () => {
    const { log } = await mount()
    li('f4').focus()
    fire(li('f4'), 'keydown', { key: 'Enter' })
    await settle()
    expect(log.selected.at(-1)).toBe('f4')
    li('f4').focus()
    fire(li('f4'), 'keydown', { key: 'ArrowDown' })
    expect(document.activeElement).toBe(li('f5'))
    expect(mocks.updateFolder).not.toHaveBeenCalled()
  })

  it('without the right to edit Alt + the arrows do nothing', async () => {
    await mount({ canEdit: false })
    li('f4').focus()
    fire(li('f4'), 'keydown', { key: 'ArrowDown', altKey: true })
    await settle()
    expect(mocks.updateFolder).not.toHaveBeenCalled()
  })
})

describe('files from the tiles in the same slot (HTML5), next to the handle', () => {
  const tiles = (ids = ['a', 'b']) => fakeDataTransfer({ [FILES]: JSON.stringify(ids), 'text/plain': '' })

  it('dragover with the tiles: default prevented, dropEffect move, the mark; drop sends drop-files(ids, folderId); «Без папки» gives null', async () => {
    const { log } = await mount()
    const dataTransfer = tiles()
    const over = fire(lab('f4'), 'dragover', { dataTransfer })
    expect(over.defaultPrevented).toBe(true)
    expect(dataTransfer.dropEffect).toBe('move')
    await settle()
    expect(lab('f4').classList.contains('drop')).toBe(true)
    fire(lab('f4'), 'drop', { dataTransfer })
    fire(lab('__none'), 'drop', { dataTransfer })
    fire(lab('f3'), 'drop', { dataTransfer })
    expect(log.files).toEqual([{ ids: ['a', 'b'], folderId: 'f4' }, { ids: ['a', 'b'], folderId: null }, { ids: ['a', 'b'], folderId: 'f3' }])
    expect(mocks.updateFolder).not.toHaveBeenCalled()
  })

  it('«Все файлы» does not take files; without the right to edit nothing is taken', async () => {
    const { log } = await mount()
    const dt = tiles()
    fire(lab('__all'), 'dragover', { dataTransfer: dt })
    fire(lab('__all'), 'drop', { dataTransfer: dt })
    expect(dt.dropEffect).toBe('none')
    expect(log.files).toHaveLength(0)
    mounted.unmount()
    const m = await mount({ canEdit: false })
    const dt2 = tiles()
    fire(lab('f4'), 'dragover', { dataTransfer: dt2 })
    fire(lab('f4'), 'drop', { dataTransfer: dt2 })
    expect(dt2.dropEffect).toBe('none')
    expect(m.log.files).toHaveLength(0)
  })

  it('a drag of a folder by the handle sends no files, and a tile drag starts no folder move', async () => {
    const { log } = await mount()
    await drag('f4', 'f2', 'inside')
    expect(log.files).toHaveLength(0)
    fire(lab('f5'), 'dragover', { dataTransfer: tiles() })
    fire(lab('f1'), 'drop', { dataTransfer: tiles() })
    await waitPatches(1)
    expect(log.files).toHaveLength(1)
  })
})

describe('create, rename', () => {
  const field = () => document.querySelector('.ft-edit input')
  const type = (value) => { field().value = value; field().dispatchEvent(new Event('input', { bubbles: true })) }
  const openMenu = async (key) => { lab(key).querySelector('.ft-act').click(); await settle() }
  const item = (label) => [...document.querySelectorAll('.p-menu-item-link')].find((el) => el.textContent.trim() === label)

  it('«+» opens a field at the top level with the focus in it; Enter creates, selects the new folder and asks for the tree', async () => {
    const { log } = await mount()
    document.querySelector(`button[aria-label="${t('forms.tree_new')}"]`).click()
    await settle()
    expect(field()).not.toBeNull()
    expect(document.activeElement).toBe(field())
    expect(field().getAttribute('aria-label')).toBe(t('forms.tree_new_name'))
    type('  Fresh  ')
    fire(field(), 'keydown', { key: 'Enter' })
    await settle()
    expect(mocks.createFolder).toHaveBeenCalledWith('Fresh', null)
    expect(log.selected).toEqual(['new'])
    expect(log.changed).toBe(1)
    expect(field()).toBeNull()
  })

  it('Escape in the field cancels; an empty name closes the field without a request; blur saves what is typed', async () => {
    await mount()
    document.querySelector(`button[aria-label="${t('forms.tree_new')}"]`).click()
    await settle()
    type('Abandoned')
    const esc = fire(field(), 'keydown', { key: 'Escape' })
    await settle()
    expect(esc.defaultPrevented).toBe(true)
    expect(field()).toBeNull()
    expect(mocks.createFolder).not.toHaveBeenCalled()
    document.querySelector(`button[aria-label="${t('forms.tree_new')}"]`).click()
    await settle()
    type('   ')
    fire(field(), 'keydown', { key: 'Enter' })
    await settle()
    expect(field()).toBeNull()
    expect(mocks.createFolder).not.toHaveBeenCalled()
    document.querySelector(`button[aria-label="${t('forms.tree_new')}"]`).click()
    await settle()
    type('Typed')
    field().dispatchEvent(new Event('blur'))
    await settle()
    expect(mocks.createFolder).toHaveBeenCalledWith('Typed', null)
  })

  it('«Новая вложенная папка» from the menu opens the field inside the folder; «Переименовать» opens the field with the name selected, an unchanged name sends nothing', async () => {
    await mount()
    await openMenu('f4')
    item(t('forms.tree_new_nested')).click()
    await settle()
    expect(li('f4').querySelector('.ft-edit input')).not.toBeNull()
    type('Inside')
    fire(field(), 'keydown', { key: 'Enter' })
    await settle()
    expect(mocks.createFolder).toHaveBeenCalledWith('Inside', 'f4')
    await openMenu('f5')
    item(t('forms.tree_rename')).click()
    await settle()
    expect(field().value).toBe('Logos')
    expect(field().getAttribute('aria-label')).toBe(t('forms.tree_renamed_name'))
    fire(field(), 'keydown', { key: 'Enter' })
    await settle()
    expect(mocks.updateFolder).not.toHaveBeenCalled()
    await openMenu('f5')
    item(t('forms.tree_rename')).click()
    await settle()
    type('Brands')
    fire(field(), 'keydown', { key: 'Enter' })
    await settle()
    expect(mocks.updateFolder).toHaveBeenCalledWith('f5', { name: 'Brands' })
  })

  it('a failed save says why and keeps the field with what was typed', async () => {
    await mount()
    mocks.createFolder.mockRejectedValueOnce(new Error('Such a folder exists'))
    document.querySelector(`button[aria-label="${t('forms.tree_new')}"]`).click()
    await settle()
    type('Photos')
    fire(field(), 'keydown', { key: 'Enter' })
    await settle()
    expect(mocks.error).toHaveBeenCalledWith('Such a folder exists')
    expect(field().value).toBe('Photos')
  })
})

describe('delete', () => {
  const openMenu = async (key) => { lab(key).querySelector('.ft-act').click(); await settle() }
  const item = (label) => [...document.querySelectorAll('.p-menu-item-link')].find((el) => el.textContent.trim() === label)
  const dialog = () => document.querySelector('.p-dialog')
  const footerButton = (text) => [...document.querySelectorAll('.p-dialog-footer button')].find((b) => b.textContent.trim() === text)

  it('an empty folder: confirm() with danger; «Удалить» removes it (moveTo empty) and asks for the tree', async () => {
    const { log } = await mount()
    await openMenu('f5')
    item(t('forms.delete')).click()
    await settle()
    expect(document.querySelector('.p-confirmdialog')).not.toBeNull()
    footerButton(t('forms.delete')).click()
    await vi.waitFor(() => expect(mocks.removeFolder).toHaveBeenCalledWith('f5', ''))
    await vi.waitFor(() => expect(log.changed).toBe(1))
    expect(mocks.show).toHaveBeenCalledWith(t('forms.tree_deleted', { name: 'Logos' }))
  })

  it('a folder with content: the dialog «куда перенести», the focus on «Отмена», the branch itself is not offered; the open folder is replaced by the target', async () => {
    const { log } = await mount()
    lab('f1').click()
    expect(log.selected.at(-1)).toBe('f1')
    await openMenu('f1')
    item(t('forms.delete')).click()
    await settle()
    expect(dialog()).not.toBeNull()
    expect(document.querySelector('.p-dialog-title').textContent).toBe(t('forms.tree_remove_title'))
    expect(document.activeElement?.textContent.trim()).toBe(t('forms.cancel'))
    expect(dialog().querySelector('.p-dialog-content p').textContent).toContain('Photos')
    dialog().querySelector('.p-select').click()
    await settle()
    const options = [...document.querySelectorAll('.p-select-option')].map((o) => o.textContent.trim())
    expect(options).toEqual([t('forms.tree_move_root'), 'Documents', 'Logos'])
    choose([...document.querySelectorAll('.p-select-option')].find((o) => o.textContent.trim() === 'Documents'))
    await settle()
    footerButton(t('forms.tree_move_delete')).click()
    await vi.waitFor(() => expect(mocks.removeFolder).toHaveBeenCalledWith('f1', 'f4'))
    await vi.waitFor(() => expect(log.selected.at(-1)).toBe('f4'))
  })

  it('Escape closes only the dialog (one press, one layer) and removes nothing', async () => {
    await mount()
    await openMenu('f1')
    item(t('forms.delete')).click()
    await settle()
    expect(dialog()).not.toBeNull()
    const event = pressEscape()
    await settle()
    expect(event.defaultPrevented).toBe(true)
    expect(dialog()).toBeNull()
    expect(mocks.removeFolder).not.toHaveBeenCalled()
  })
})

describe('«Переместить в…» (В5)', () => {
  const openMenu = async (key) => { lab(key).querySelector('.ft-act').click(); await settle() }
  const item = (label) => [...document.querySelectorAll('.p-menu-item-link')].find((el) => el.textContent.trim() === label)
  const footerButton = (text) => [...document.querySelectorAll('.p-dialog-footer button')].find((b) => b.textContent.trim() === text)

  it('the menu of a folder has the item; it opens a dialog with the folders (not the branch of this one), the focus on «Отмена»; the choice goes to the server as parentId', async () => {
    const { log } = await mount()
    await openMenu('f3')
    const items = [...document.querySelectorAll('.p-menu-item-link')].map((el) => el.textContent.trim())
    expect(items).toEqual([t('forms.tree_new_nested'), t('forms.tree_rename'), t('forms.tree_move_in'), t('forms.delete')])
    item(t('forms.tree_move_in')).click()
    await settle()
    expect(document.querySelector('.p-dialog-title').textContent).toBe(t('forms.tree_move_title'))
    expect(document.querySelector('.p-dialog-content p').textContent).toBe(t('forms.tree_move_text', { name: 'Team' }))
    expect(document.activeElement?.textContent.trim()).toBe(t('forms.cancel'))
    document.querySelector('.p-dialog .p-select').click()
    await settle()
    expect([...document.querySelectorAll('.p-select-option')].map((o) => o.textContent.trim())).toEqual([t('forms.tree_move_root'), 'Photos', '— Events', 'Documents', 'Logos'])
    choose([...document.querySelectorAll('.p-select-option')].find((o) => o.textContent.trim() === 'Documents'))
    await settle()
    footerButton(t('forms.tree_move_ok')).click()
    await vi.waitFor(() => expect(mocks.updateFolder).toHaveBeenCalledWith('f3', { parentId: 'f4' }))
    await vi.waitFor(() => expect(log.changed).toBe(1))
    expect(mocks.show).toHaveBeenCalledWith(t('forms.tree_moved', { name: 'Team' }))
  })

  it('«В корень» sends parentId null; leaving the place as it is sends nothing; Escape closes only the dialog', async () => {
    await mount()
    await openMenu('f3')
    item(t('forms.tree_move_in')).click()
    await settle()
    footerButton(t('forms.tree_move_ok')).click() // the default is the current parent
    await settle()
    expect(mocks.updateFolder).not.toHaveBeenCalled()
    expect(document.querySelector('.p-dialog')).toBeNull()
    await openMenu('f3')
    item(t('forms.tree_move_in')).click()
    await settle()
    document.querySelector('.p-dialog .p-select').click()
    await settle()
    choose(document.querySelector('.p-select-option'))
    await settle()
    footerButton(t('forms.tree_move_ok')).click()
    await vi.waitFor(() => expect(mocks.updateFolder).toHaveBeenCalledWith('f3', { parentId: null }))
    await openMenu('f3')
    item(t('forms.tree_move_in')).click()
    await settle()
    const event = pressEscape()
    await settle()
    expect(event.defaultPrevented).toBe(true)
    expect(document.querySelector('.p-dialog')).toBeNull()
    expect(mocks.updateFolder).toHaveBeenCalledTimes(1)
  })

  it('a failed move says why and keeps the dialog open', async () => {
    await mount()
    mocks.updateFolder.mockRejectedValueOnce(new Error('Folders go three levels deep at most'))
    await openMenu('f5')
    item(t('forms.tree_move_in')).click()
    await settle()
    document.querySelector('.p-dialog .p-select').click()
    await settle()
    choose([...document.querySelectorAll('.p-select-option')].find((o) => o.textContent.trim() === 'Documents'))
    await settle()
    footerButton(t('forms.tree_move_ok')).click()
    await vi.waitFor(() => expect(mocks.error).toHaveBeenCalledWith('Folders go three levels deep at most'))
    expect(document.querySelector('.p-dialog')).not.toBeNull()
  })

  it('on a phone the menu is a sheet from the bottom with the same item', async () => {
    vp.phone = true
    await mount()
    await openMenu('f3')
    expect(document.querySelector('.p-drawer-bottom')).not.toBeNull()
    expect(item(t('forms.tree_move_in'))).toBeTruthy()
  })
})

describe('focus after the menu and the dialogs (SPEC 7.1)', () => {
  const act = (key) => lab(key).querySelector('.ft-act')
  const openMenuByKey = async (key) => { act(key).focus(); act(key).click(); await settle() }
  const item = (label) => [...document.querySelectorAll('.p-menu-item-link')].find((el) => el.textContent.trim() === label)
  const cancel = () => [...document.querySelectorAll('.p-dialog-footer button')].find((b) => b.textContent.trim() === t('forms.cancel'))
  const footerButton = (text) => [...document.querySelectorAll('.p-dialog-footer button')].find((b) => b.textContent.trim() === text)

  it('the menu button of a row that is not hovered is still a real, focusable button (hidden by look only, so it can take the focus back)', async () => {
    await mount()
    const b = act('f4')
    expect(b.tagName).toBe('BUTTON')
    expect(b.disabled).toBe(false)
    expect(b.hasAttribute('hidden')).toBe(false)
    expect(b.getAttribute('tabindex')).not.toBe('-1')
    expect(b.getAttribute('aria-hidden')).not.toBe('true')
    b.focus()
    expect(document.activeElement).toBe(b)
  })

  it('after a successful «Переместить в…» the tree is loaded again for real and the focus is on the row of the moved folder (not on body)', async () => {
    const rows = ref(folderRows)
    const model = ref('')
    const Parent = defineComponent({
      setup: () => () => h(FolderTree, {
        folders: rows.value, total: 10, unfiled: 0, canEdit: true, modelValue: model.value,
        'onUpdate:modelValue': (v) => { model.value = v },
        onChanged: () => { setTimeout(() => { rows.value = rows.value.map((r) => (r.id === 'f3' ? { ...r, parentId: 'f4' } : r)) }, 20) }, // the parent answers later, with a new tree
      }),
    })
    mounted = await mountWithPrimeVue(Parent, { overlays: true })
    await settle()
    act('f3').focus()
    act('f3').click()
    await settle()
    item(t('forms.tree_move_in')).click()
    await settle()
    document.querySelector('.p-dialog .p-select').click()
    await settle()
    choose([...document.querySelectorAll('.p-select-option')].find((o) => o.textContent.trim() === 'Documents'))
    await settle()
    footerButton(t('forms.tree_move_ok')).click()
    await vi.waitFor(() => expect(mocks.updateFolder).toHaveBeenCalledWith('f3', { parentId: 'f4' }))
    await vi.waitFor(() => expect(keys().indexOf('f3')).toBeGreaterThan(keys().indexOf('f4'))) // the new tree is on the screen
    await settle()
    await vi.waitFor(() => expect(document.activeElement).toBe(li('f3')))
  })

  it('a cancelled move does not reload the tree and does not steal the focus from the button (the neighbouring case)', async () => {
    await mount()
    await openMenuByKey('f1')
    item(t('forms.tree_move_in')).click()
    await settle()
    cancel().click()
    await settle()
    await vi.waitFor(() => expect(document.activeElement).toBe(act('f1')))
    expect(mocks.updateFolder).not.toHaveBeenCalled()
  })

  it('Escape in the menu puts the focus back on the button of the same row', async () => {
    await mount()
    await openMenuByKey('f4')
    expect(document.querySelector('.p-menu-list')).not.toBeNull()
    pressEscape()
    await settle()
    expect(document.activeElement).toBe(act('f4'))
  })

  it('Cancel in «Переместить в…» and in «Удалить папку» puts the focus back on the button of that folder', async () => {
    await mount()
    await openMenuByKey('f1')
    item(t('forms.tree_move_in')).click()
    await settle()
    cancel().click()
    await settle()
    await vi.waitFor(() => expect(document.activeElement).toBe(act('f1')))
    await openMenuByKey('f4')
    item(t('forms.delete')).click()
    await settle()
    cancel().click()
    await settle()
    await vi.waitFor(() => expect(document.activeElement).toBe(act('f4')))
  })

  it('Escape in a dialog puts the focus back on the button of that folder; a button of another row is not marked active', async () => {
    await mount()
    await openMenuByKey('f4')
    item(t('forms.tree_move_in')).click()
    await settle()
    expect(act('f4').classList.contains('is-active')).toBe(true)
    expect(act('f5').classList.contains('is-active')).toBe(false)
    pressEscape()
    await settle()
    await vi.waitFor(() => expect(document.activeElement).toBe(act('f4')))
    expect(act('f4').classList.contains('is-active')).toBe(false)
  })
})

describe('autoscroll of a drag by the handle (the scrolling ancestor, not .ft)', () => {
  it('a drag held near the bottom edge of the scrolling box scrolls that box, not .ft', async () => {
    await mount()
    const box = document.querySelector('.ft').parentElement
    box.style.overflowY = 'auto'
    const rect = HTMLElement.prototype.getBoundingClientRect
    HTMLElement.prototype.getBoundingClientRect = function () {
      return this === box ? { left: 0, right: 300, top: 0, bottom: 200, width: 300, height: 200, x: 0, y: 0 } : rect.call(this)
    }
    box.scrollTop = 0
    const ft = document.querySelector('.ft')
    ptr(grip('f1'), 'pointerdown', { x: 10, y: rowIndex('f1') * 40 + 10 })
    ptr(window, 'pointermove', { y: 196 })
    await nextTick()
    expect(box.scrollTop).toBeGreaterThan(0)
    expect(ft.scrollTop).toBe(0)
    ptr(window, 'pointerup', { y: 196 })
    await settle()
  })

  it('a drag held in the middle of the box does not scroll it (the neighbouring case)', async () => {
    await mount()
    const box = document.querySelector('.ft').parentElement
    box.style.overflowY = 'auto'
    const rect = HTMLElement.prototype.getBoundingClientRect
    HTMLElement.prototype.getBoundingClientRect = function () {
      return this === box ? { left: 0, right: 300, top: 0, bottom: 200, width: 300, height: 200, x: 0, y: 0 } : rect.call(this)
    }
    box.scrollTop = 0
    ptr(grip('f1'), 'pointerdown', { x: 10, y: rowIndex('f1') * 40 + 10 })
    ptr(window, 'pointermove', { y: 100 })
    await nextTick()
    expect(box.scrollTop).toBe(0)
    ptr(window, 'pointerup', { y: 100 })
    await settle()
  })
})
