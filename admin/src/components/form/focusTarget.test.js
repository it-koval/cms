// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { focusTargetOf } from './focusTarget.js'

const el = (html) => { const d = document.createElement('div'); d.innerHTML = html; return d }

describe('the control a field offers to the focus', () => {
  it('is the one marked data-focus-target, whatever comes before it', () => {
    const f = el('<div class="lbl"><button class="revert">r</button></div><input id="a"><span role="combobox" data-focus-target id="b"></span>')
    expect(focusTargetOf(f).id).toBe('b')
  })
  it('is the editor of a rich-text field, not a button of its toolbar', () => {
    const f = el('<div class="rt"><button data-focus-target id="t">B</button><div contenteditable="true" id="ed"></div></div>')
    expect(focusTargetOf(f).id).toBe('ed')
  })
  it('falls back to the first usual control outside the label row for a field that marked nothing', () => {
    const f = el('<div class="lbl"><button id="revert">r</button></div><input type="checkbox" id="skip"><textarea id="ta"></textarea><button id="later"></button>')
    expect(focusTargetOf(f).id).toBe('ta')
    expect(focusTargetOf(el('<div class="lbl"><input role="switch" type="checkbox" id="sw"></div>')).id).toBe('sw')
  })
  it('a field with nothing to focus gives null', () => {
    expect(focusTargetOf(el('<p>text</p>'))).toBeNull()
    expect(focusTargetOf(null)).toBeNull()
  })
})
