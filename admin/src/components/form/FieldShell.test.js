// @vitest-environment jsdom
import { reactive } from 'vue'
import { afterEach, describe, expect, it } from 'vitest'
import FieldShell from './FieldShell.vue'
import { mountField, resetOverlays, settle } from './fieldTestKit.js'
import { t } from '@/i18n/index.js'

let m
afterEach(async () => { m?.unmount(); m = null; await resetOverlays() })
const mountShell = async (props, slots = { default: () => 'control' }) => { m = await mountField(FieldShell, reactive({ label: 'Title', path: 'title', ...props }), { slots }); return m.root }

describe('the label row', () => {
  it('a label for the control, the star of a required field (hidden from a screen reader) and no attributes but the class and the path', async () => {
    const root = await mountShell({ forId: 'x', required: true })
    const label = root.querySelector('label[for=x]')
    expect(label.firstChild.textContent).toBe('Title')
    expect(label.querySelector('.req').getAttribute('aria-hidden')).toBe('true')
    expect([...root.querySelector('.field').attributes].map((a) => a.name).sort()).toEqual(['class', 'data-field-path'])
    expect(root.querySelector('.field').getAttribute('data-field-path')).toBe('title')
  })
  it('no star by default; a composite control gets a span with the label id for aria-labelledby', async () => {
    const root = await mountShell({ labelId: 'x_l' })
    expect(root.querySelector('.req')).toBeNull()
    expect(root.querySelector('label')).toBeNull()
    expect(root.querySelector('span#x_l').textContent).toBe('Title')
  })
  it('the id of the label stays on a label that points at a control (a Select reads it)', async () => {
    const root = await mountShell({ forId: 'x', labelId: 'x_l' })
    expect(root.querySelector('label#x_l[for=x]')).toBeTruthy()
  })
  it('the slot of the label replaces the label (a switch draws its own)', async () => {
    const root = await mountShell({}, { label: () => 'my label', default: () => 'control' })
    expect(root.querySelector('.lbl').textContent).toContain('my label')
    expect(root.querySelector('label')).toBeNull()
  })
  it('the length budget and the count of a repeater are in the same row', async () => {
    let root = await mountShell({ forId: 'x', budget: { n: 5, max: 10 } })
    expect(root.querySelector('.lbl .budget').textContent).toBe('5 / 10')
    m.unmount()
    root = await mountShell({ count: 3 })
    expect(root.querySelector('.lbl .budget').textContent).toBe('3')
  })
})

describe('the change mark', () => {
  it('the top field has the «Изменено» mark with a link button', async () => {
    const root = await mountShell({ forId: 'x', top: true, changed: true })
    const btn = root.querySelector('.mark button.revert')
    expect(btn.classList.contains('p-button')).toBe(true)
    expect(btn.classList.contains('p-button-link')).toBe(true)
    expect(btn.textContent).toContain(t('forms.revert'))
    expect(root.querySelector('.mark').textContent).toContain(t('forms.changed'))
    expect(root.querySelector('.field').classList.contains('is-changed')).toBe(true)
  })
  it('a click on the revert button sends the revert event', async () => {
    let reverted = 0
    const root = await mountShell({ forId: 'x', top: true, changed: true, onRevert: () => { reverted++ } })
    root.querySelector('.mark button.revert').click()
    expect(reverted).toBe(1)
  })
  it('a nested field has no mark', async () => {
    const root = await mountShell({ forId: 'x' })
    expect(root.querySelector('.mark')).toBeNull()
  })
})

describe('help and error', () => {
  it('the help has its id, the error is a Message in a wrapper with its id and says the text', async () => {
    const root = await mountShell({ forId: 'x', help: 'Hint', helpId: 'x_h', error: 'Broken', errorId: 'x_e' })
    expect(root.querySelector('#x_h').textContent).toBe('Hint')
    const err = root.querySelector('#x_e')
    expect(err.textContent).toContain('Broken')
    expect(err.querySelector('.p-message')).toBeTruthy()
    expect(err.querySelector('.p-message').getAttribute('role')).toBe('alert')
    expect(root.querySelector('.field').classList.contains('is-error')).toBe(true)
  })
  it('the error goes away and the field stops being red', async () => {
    const props = reactive({ label: 'T', forId: 'x', error: 'Broken', errorId: 'x_e' })
    m = await mountField(FieldShell, props, { slots: { default: () => 'control' } })
    props.error = ''; await settle()
    expect(m.root.querySelector('#x_e')).toBeNull()
    expect(m.root.querySelector('.field').classList.contains('is-error')).toBe(false)
  })
})
