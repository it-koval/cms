// @vitest-environment jsdom
import { nextTick, reactive } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import RichText from './RichText.vue'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import './fieldTestKit.js' // the stubs PrimeVue asks the browser for
import { sanitizeHtml, setHeadlineMarks } from '@/utils/html.js'
import { t } from '@/i18n/index.js'

// The picker is unrelated to editing; the component, editor, schema and toolbar stay real.
vi.mock('./MediaPickerDialog.vue', () => ({ default: { render: () => null } }))

const mounted = []
const settle = async () => {
  await nextTick()
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  await nextTick()
}
async function mountEditor(options = {}) {
  const props = reactive({ mode: 'article', modelValue: '', ...options })
  const changes = vi.fn((value) => { props.modelValue = value })
  props['onUpdate:modelValue'] = changes
  const mount = await mountWithPrimeVue(RichText, { props })
  const box = mount.root
  mounted.push(() => mount.unmount())
  await settle()
  const editor = box.querySelector('.tiptap').editor
  // jsdom has no layout/Range geometry. Keep content commands real and skip their scrolling.
  editor.setOptions({ editorProps: { ...editor.options.editorProps, handleScrollToSelection: () => true } })
  const button = (key) => [...box.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === t(key) || b.textContent.trim() === t(key))
  const click = async (key) => { const b = button(key); expect(b, key).toBeDefined(); b.click(); await settle(); return b }
  return { props, changes, box, editor, button, click }
}
afterEach(() => {
  mounted.splice(0).reverse().forEach((unmount) => unmount())
  setHeadlineMarks(['gradient'])
  delete window.ITK_ADMIN
})

describe('RichText: Tiptap 3 document and editing contract', () => {
  it.each(['headline', 'rich', 'article'])('external %s replacements update the document without update events or model emissions', async (mode) => {
    const { props, changes, editor } = await mountEditor({ mode, modelValue: 'old' })
    const updates = vi.fn()
    editor.on('update', updates)
    props.modelValue = mode === 'headline' ? 'Restored <span class="grad">headline</span><br>second line' : '<p>Restored <strong>text</strong></p>'
    await settle()
    expect(editor.getText()).toContain('Restored')
    expect(updates).not.toHaveBeenCalled()
    expect(changes).not.toHaveBeenCalled()
    props.modelValue = ''
    await settle()
    expect(editor.isEmpty).toBe(true)
    expect(updates).not.toHaveBeenCalled()
    expect(changes).not.toHaveBeenCalled()
  })

  it('round-trips legacy article tables, image attributes and original addresses after editing and reload', async () => {
    window.ITK_ADMIN = { images: { uploadUrl: '/uploads', variantDir: '_variants', widths: [320, 640, 960] } }
    const legacy = '<h2>Article</h2><p><strong>Bold</strong> <em>italic</em> <a href="/relative">link</a></p>'
      + '<blockquote><p>Quote</p></blockquote><ul><li><p>Bullet</p></li></ul><ol><li><p>Number</p></li></ol><hr>'
      + '<table><thead><tr><th colspan="2">Heading</th></tr></thead><tbody><tr><td rowspan="2"><strong>First</strong><br>line</td><td>Top</td></tr><tr><td><a href="https://example.com">Bottom</a></td></tr></tbody></table>'
      + '<img src="/uploads/2026/original.jpg" alt="Photo" width="640" height="480" data-align="right">'
    const { changes, box, editor } = await mountEditor({ modelValue: legacy })
    expect(changes).not.toHaveBeenCalled()
    expect(box.querySelector('.tiptap img').getAttribute('src')).toBe('/uploads/_variants/w960/2026/original.webp')
    expect(editor.state.doc.lastChild.type.name).toBe('image')
    expect(editor.state.doc.lastChild.attrs).toMatchObject({ src: '/uploads/2026/original.jpg', width: '640', height: '480', align: 'right' })
    editor.commands.insertContentAt(1, '!')
    await settle()
    const saved = changes.mock.lastCall[0]
    expect(saved).toBe(sanitizeHtml(legacy.replace('<h2>', '<h2>!'), 'article'))
    const reloaded = await mountEditor({ modelValue: saved })
    reloaded.editor.commands.insertContentAt(1, '?')
    await settle()
    expect(reloaded.changes.mock.lastCall[0]).toBe(saved.replace('<h2>', '<h2>?'))
  })

  it('keeps image-only and table-only articles as content without inserting a trailing paragraph', async () => {
    for (const html of ['<img src="/uploads/photo.jpg" alt="">', '<table><tbody><tr><td>Cell</td></tr></tbody></table>']) {
      const { editor, changes } = await mountEditor({ modelValue: html })
      expect(editor.isEmpty).toBe(false)
      expect(editor.state.doc.childCount).toBe(1)
      expect(changes).not.toHaveBeenCalled()
    }
  })

  it('keeps headline gradients and Enter inside a single paragraph, including the no-break mode', async () => {
    const { editor, changes, click } = await mountEditor({ mode: 'headline', modelValue: 'One <span class="grad">two</span><br>Three' })
    editor.commands.setTextSelection(2)
    await click('forms.rt_gradient')
    expect(changes.mock.lastCall[0]).toBe('<span class="grad">One</span> <span class="grad">two</span><br>Three')
    editor.commands.setTextSelection(editor.state.doc.content.size - 1)
    editor.commands.keyboardShortcut('Enter')
    editor.commands.insertContent('Four')
    await settle()
    expect(changes.mock.lastCall[0]).toBe('<span class="grad">One</span> <span class="grad">two</span><br>Three<br>Four')
    expect(editor.state.doc.childCount).toBe(1)
    const noBreak = await mountEditor({ mode: 'headline', allowBreak: false, modelValue: 'Single' })
    noBreak.editor.commands.setTextSelection(noBreak.editor.state.doc.content.size - 1)
    noBreak.editor.commands.keyboardShortcut('Enter')
    await settle()
    expect(noBreak.editor.getText()).toBe('Single')
    expect(noBreak.changes).not.toHaveBeenCalled()
  })

  it('uses the site gradient capability and keeps new StarterKit formatting out of the schema', async () => {
    setHeadlineMarks([])
    for (const mode of ['headline', 'rich', 'article']) {
      const { editor, button } = await mountEditor({ mode, modelValue: '<span class="grad">Text</span>' })
      expect(editor.schema.marks.underline).toBeUndefined()
      expect(editor.schema.marks.gradient).toBeUndefined()
      expect(editor.extensionManager.extensions.filter((extension) => extension.name === 'link')).toHaveLength(mode === 'headline' ? 0 : 1)
      expect(button('forms.rt_gradient')).toBeUndefined()
    }
  })

  it('updates toolbar state and preserves undo/redo after a real formatting change', async () => {
    const { editor, changes, button, click } = await mountEditor({ modelValue: '<p>Text</p>' })
    editor.commands.setTextSelection({ from: 1, to: 5 })
    await click('forms.rt_bold')
    expect(changes.mock.lastCall[0]).toBe('<p><strong>Text</strong></p>')
    expect(button('forms.rt_bold').getAttribute('aria-pressed')).toBe('true')
    expect(button('forms.rt_undo').disabled).toBe(false)
    await click('forms.rt_undo')
    expect(changes.mock.lastCall[0]).toBe('<p>Text</p>')
    expect(button('forms.rt_redo').disabled).toBe(false)
    await click('forms.rt_redo')
    expect(changes.mock.lastCall[0]).toBe('<p><strong>Text</strong></p>')
  })

  it('refreshes toolbar state on selection changes without emitting content changes', async () => {
    const { editor, changes, button } = await mountEditor({ modelValue: '<p><strong>Bold</strong> plain</p>' })
    editor.commands.setTextSelection(2)
    await expect.poll(() => button('forms.rt_bold').getAttribute('aria-pressed')).toBe('true')
    editor.commands.setTextSelection(8)
    await expect.poll(() => button('forms.rt_bold').getAttribute('aria-pressed')).toBe('false')
    expect(changes).not.toHaveBeenCalled()
  })

  it('keeps rich mode formatting and applies links through the toolbar', async () => {
    const { editor, box, changes, click } = await mountEditor({ mode: 'rich', modelValue: '<p>Text</p><ul><li><p>Bullet</p></li></ul><ol><li><p>Number</p></li></ol>' })
    editor.commands.setTextSelection({ from: 1, to: 5 })
    await click('forms.rt_link')
    const input = box.querySelector('.rt-link input')
    input.value = 'example.com'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    await click('forms.rt_apply')
    expect(changes.mock.lastCall[0]).toBe('<p><a href="https://example.com" target="_blank" rel="noopener noreferrer">Text</a></p><ul><li><p>Bullet</p></li></ul><ol><li><p>Number</p></li></ol>')
    expect(editor.schema.nodes.heading).toBeUndefined()
    expect(editor.schema.nodes.table).toBeUndefined()
  })

  it('inserts and edits tables through the toolbar with the migrated table nodes', async () => {
    const { box, editor, changes, button, click } = await mountEditor({ modelValue: '<p>Text</p>' })
    editor.commands.setTextSelection(editor.state.doc.content.size - 1)
    await click('forms.rt_table_label')
    expect(box.querySelectorAll('.tiptap tr')).toHaveLength(3)
    expect(box.querySelectorAll('.tiptap th')).toHaveLength(3)
    expect(button('forms.rt_table_label').disabled).toBe(true)
    await click('forms.rt_row_add_label')
    expect(box.querySelectorAll('.tiptap tr')).toHaveLength(4)
    await click('forms.rt_col_add_label')
    expect(box.querySelector('.tiptap tr').children).toHaveLength(4)
    expect(changes.mock.lastCall[0]).toContain('<table>')
    await click('forms.rt_table_del')
    expect(box.querySelector('.tiptap table')).toBeNull()
    expect(changes.mock.lastCall[0]).not.toContain('<table>')
  })
})

it('updates validation on the actual rich textbox while preserving content and caret focus', async () => {
  const { props, box, editor, changes } = await mountEditor({ mode: 'rich', modelValue: '<p>Keep my words</p>', ariaDescribedby: 'hint' })
  const textbox = box.querySelector('.tiptap')
  textbox.focus()
  props.invalid = true
  props.ariaDescribedby = 'hint field-error'
  await settle()
  expect(textbox.getAttribute('aria-invalid')).toBe('true')
  expect(textbox.getAttribute('aria-describedby')).toBe('hint field-error')
  expect(document.activeElement).toBe(textbox)
  props.invalid = false
  props.ariaDescribedby = 'hint'
  await settle()
  expect(textbox.hasAttribute('aria-invalid')).toBe(false)
  expect(textbox.getAttribute('aria-describedby')).toBe('hint')
  expect(editor.getText()).toBe('Keep my words')
  expect(changes).not.toHaveBeenCalled()
})

describe('RichText: the toolbar on PrimeVue (SPEC 4.5.2 №20, 21)', () => {
  it('is a Toolbar with real buttons: ToggleButton for states (aria-pressed), Button for actions, no title attributes and no raw rt-b buttons', async () => {
    const { box } = await mountEditor({ mode: 'article' })
    expect(box.querySelector('[role=toolbar][aria-label]')).toBeTruthy()
    expect(box.querySelectorAll('.p-toolbar').length).toBeGreaterThanOrEqual(1)
    const bold = [...box.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === t('forms.rt_bold'))
    expect(bold.classList.contains('p-togglebutton')).toBe(true)
    expect(['true', 'false']).toContain(bold.getAttribute('aria-pressed'))
    const undo = [...box.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === t('forms.rt_undo'))
    expect(undo.classList.contains('p-button')).toBe(true)
    expect(undo.hasAttribute('aria-pressed')).toBe(false)
    expect(box.querySelector('[title]')).toBeNull()
    expect(box.querySelector('.rt-b')).toBeNull()
    expect(box.querySelectorAll('.rt-sep').length).toBeGreaterThan(0)
  })

  it('the headline panel stays a group, not a toolbar, and the text panel has its own name', async () => {
    const headline = await mountEditor({ mode: 'headline', modelValue: 'One' })
    expect(headline.box.querySelector('.p-toolbar').getAttribute('role')).toBe('group')
    const rich = await mountEditor({ mode: 'rich', modelValue: '<p>Text</p>' })
    expect(rich.box.querySelector('.p-toolbar').getAttribute('aria-label')).toBe(t('forms.rt_toolbar_text'))
  })

  it('aria-pressed follows the editor, also when a click leaves the state as it was (paragraph on a paragraph, link with the caret in a link)', async () => {
    const { editor, button, click } = await mountEditor({ modelValue: '<p>Text</p>' })
    editor.commands.setTextSelection(2)
    await settle()
    expect(button('forms.rt_paragraph_title').getAttribute('aria-pressed')).toBe('true')
    await click('forms.rt_paragraph_title') // «Абзац» on a paragraph: nothing changes in the editor
    await expect.poll(() => button('forms.rt_paragraph_title').getAttribute('aria-pressed')).toBe('true')
    await click('forms.rt_h2_label')
    await expect.poll(() => button('forms.rt_h2_label').getAttribute('aria-pressed')).toBe('true')
    expect(button('forms.rt_paragraph_title').getAttribute('aria-pressed')).toBe('false')
    editor.commands.setContent('<p><a href="/x">Text</a></p>')
    editor.commands.setTextSelection(2)
    await settle()
    expect(button('forms.rt_link').getAttribute('aria-pressed')).toBe('true')
    await click('forms.rt_link') // opens the row: the link state is still «a link»
    await expect.poll(() => button('forms.rt_link').getAttribute('aria-pressed')).toBe('true')
    await click('forms.rt_link') // closes it
    await expect.poll(() => button('forms.rt_link').getAttribute('aria-pressed')).toBe('true')
    editor.commands.setTextSelection(1)
    editor.commands.setContent('<p>Plain</p>')
    editor.commands.setTextSelection(2)
    await settle()
    await expect.poll(() => button('forms.rt_link').getAttribute('aria-pressed')).toBe('false')
  })

  it('bold on and off keeps aria-pressed equal to editor.isActive and sends the same HTML as before', async () => {
    const { editor, changes, button, click } = await mountEditor({ mode: 'rich', modelValue: '<p>Word</p>' })
    editor.commands.setTextSelection({ from: 1, to: 5 })
    await settle()
    await click('forms.rt_bold')
    expect(changes.mock.lastCall[0]).toBe('<p><strong>Word</strong></p>')
    expect(button('forms.rt_bold').getAttribute('aria-pressed')).toBe(String(editor.isActive('bold')))
    await click('forms.rt_bold')
    expect(changes.mock.lastCall[0]).toBe('<p>Word</p>')
    expect(button('forms.rt_bold').getAttribute('aria-pressed')).toBe(String(editor.isActive('bold')))
    expect(button('forms.rt_bold').getAttribute('aria-pressed')).toBe('false')
  })

  it('the link row is an InputGroup under the toolbar: Enter applies, Escape closes only the row, the unlink button waits for a link', async () => {
    const { editor, box, changes, click, button } = await mountEditor({ mode: 'rich', modelValue: '<p>Text</p>' })
    editor.commands.setTextSelection({ from: 1, to: 5 })
    await click('forms.rt_link')
    const row = box.querySelector('.rt-link')
    expect(row.classList.contains('p-inputgroup')).toBe(true)
    const input = row.querySelector('input')
    expect(row.querySelectorAll('button')).toHaveLength(2)
    expect(button('forms.rt_unlink').disabled).toBe(true)
    input.value = 'example.com'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
    await settle()
    expect(changes.mock.lastCall[0]).toContain('href="https://example.com"')
    expect(box.querySelector('.rt-link')).toBeNull()
    await click('forms.rt_link')
    const again = box.querySelector('.rt-link input')
    const esc = new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true })
    again.dispatchEvent(esc)
    await settle()
    expect(esc.defaultPrevented).toBe(true)
    expect(box.querySelector('.rt-link')).toBeNull()
  })

  it('says aria-required on the textbox of a required editor, and takes it away when the field stops being required', async () => {
    const { props, box } = await mountEditor({ mode: 'rich', modelValue: '', required: true })
    const textbox = box.querySelector('.tiptap')
    expect(textbox.getAttribute('aria-required')).toBe('true')
    props.required = false
    await settle()
    expect(textbox.hasAttribute('aria-required')).toBe(false)
  })

  it('tooltips are off on a touch screen and a click through a tooltip button works', async () => {
    const { vp } = await import('@/utils/viewport.js')
    const { tip } = await import('@/primevue/tip.js')
    vp.touch = true
    expect(tip('x').disabled).toBe(true)
    vp.touch = false
    expect(tip('x').disabled).toBe(false)
    const { editor, changes, click } = await mountEditor({ modelValue: '<p>Text</p>' })
    editor.commands.setTextSelection({ from: 1, to: 5 })
    await click('forms.rt_italic')
    expect(changes.mock.lastCall[0]).toBe('<p><em>Text</em></p>')
  })
})
