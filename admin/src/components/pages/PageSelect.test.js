// @vitest-environment jsdom
// PageSelect (SPEC 4.6.1 Д6, Е2; 13.6 П4 variant A): the value '' shows its own label, a pick of the SAME option emits nothing, `lvl` indents an option of the tree of pages.
import { h, ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { resetAll, settle } from '@/test/overlayKit.js'
import PageSelect from './PageSelect.vue'

let mounted
afterEach(async () => { await settle(); mounted?.unmount(); mounted = null; await resetAll() })

const OPTIONS = [{ value: '', label: 'Верхний уровень' }, { value: 'p1', label: 'О нас', lvl: 1 }, { value: 'p2', label: 'Команда', lvl: 2 }]
async function mount(initial = '') {
  const value = ref(initial)
  const emitted = vi.fn()
  mounted = await mountWithPrimeVue({
    render: () => h(PageSelect, { id: 'ps', modelValue: value.value, options: OPTIONS, ariaLabel: 'Родитель', 'onUpdate:modelValue': (v) => { emitted(v); value.value = v } }),
  })
  await settle()
  return { value, emitted, root: mounted.root }
}
async function openList(root) {
  root.querySelector('[data-focus-target]').click()
  await settle()
}
const optionEls = () => [...document.querySelectorAll('.p-select-option')]
// Select picks on mousedown
const pick = (el) => el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }))

describe('PageSelect', () => {
  it("the option with the value '' shows its own label, not a blank", async () => {
    const { root } = await mount('')
    expect(root.querySelector('.p-select-label').textContent.trim()).toBe('Верхний уровень')
  })

  it('a pick of the option already chosen emits nothing', async () => {
    const { emitted, root } = await mount('p1')
    expect(root.querySelector('.p-select-label').textContent.trim()).toBe('О нас')
    await openList(root)
    pick(optionEls().find((o) => o.textContent.includes('О нас')))
    await settle()
    expect(emitted).not.toHaveBeenCalled()
  })

  it("a pick of the option '' emits '' and the other option emits its value; the label follows", async () => {
    const { emitted, root } = await mount('p1')
    await openList(root)
    pick(optionEls().find((o) => o.textContent.includes('Верхний уровень')))
    await settle()
    expect(emitted).toHaveBeenCalledWith('')
    expect(root.querySelector('.p-select-label').textContent.trim()).toBe('Верхний уровень')
    await openList(root)
    pick(optionEls().find((o) => o.textContent.includes('Команда')))
    await settle()
    expect(emitted).toHaveBeenLastCalledWith('p2')
  })

  it('lvl indents an option of the list by 14 px per level', async () => {
    const { root } = await mount('')
    await openList(root)
    const pads = optionEls().map((o) => o.querySelector('span').style.paddingLeft)
    expect(pads).toEqual(['', '14px', '28px'])
  })
})
