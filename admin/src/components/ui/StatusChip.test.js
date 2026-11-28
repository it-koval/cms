// @vitest-environment jsdom
// StatusChip is a Tag of PrimeVue (SPEC 4.4.3): the severity, the class of a draft and the mark in the #icon slot.
import { afterEach, expect, it } from 'vitest'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import StatusChip from './StatusChip.vue'

let mounted
afterEach(() => mounted?.unmount())

const SEVERITIES = ['p-tag-success', 'p-tag-secondary', 'p-tag-danger', 'p-tag-warn', 'p-tag-info']
async function chip(props) {
  mounted = await mountWithPrimeVue(StatusChip, { props })
  return mounted.root.firstElementChild
}

it.each([
  { status: 'published', text: 'Опубликована', severity: 'p-tag-success', mark: 'dot', draft: false },
  { status: 'draft', text: 'Черновик', severity: 'p-tag-secondary', mark: 'dot', draft: true },
  { status: 'changed', text: 'Есть правки', severity: 'p-tag-secondary', mark: 'dot', draft: true },
  { status: 'new', text: 'Новая', severity: null, mark: null, draft: false },
  { status: 'delivered', text: 'Доставлено', severity: 'p-tag-success', mark: 'icon', draft: false },
  { status: 'pending', text: 'Не отправлялось', severity: 'p-tag-secondary', mark: null, draft: false },
  { status: 'failed', text: 'Ошибка доставки', severity: 'p-tag-danger', mark: 'icon', draft: false },
  { status: 'ai', text: 'ai', severity: null, mark: null, draft: false }, // an unknown status: its own name, no colour
])('renders $status as a Tag with the right severity and mark', async ({ status, text, severity, mark, draft }) => {
  const el = await chip({ status })
  expect(el.classList.contains('p-tag')).toBe(true)
  expect(el.classList.contains('p-tag-rounded')).toBe(true)
  expect(el.textContent.trim()).toBe(text)
  expect(SEVERITIES.filter((c) => el.classList.contains(c))).toEqual(severity ? [severity] : [])
  expect(el.classList.contains('tag-draft')).toBe(draft)
  expect(!!el.querySelector('.dot')).toBe(mark === 'dot')
  expect(!!el.querySelector('.ic')).toBe(mark === 'icon')
  expect(el.querySelector('svg:not(.ic)')).toBeNull()
})

it('the dot is the slot #icon: it carries the icon class of the Tag and is hidden from screen readers', async () => {
  const el = await chip({ status: 'published' })
  const dot = el.querySelector('.dot')
  expect(dot.classList.contains('p-tag-icon')).toBe(true)
  expect(dot.getAttribute('aria-hidden')).toBe('true')
})

it('warn takes its words from the label, a count follows the label', async () => {
  const warn = await chip({ status: 'warn', label: 'Ждёт проверки' })
  expect(warn.textContent.trim()).toBe('Ждёт проверки')
  expect(warn.classList.contains('p-tag-warn')).toBe(true)
  mounted.unmount()
  const counted = await chip({ status: 'changed', count: 2 })
  expect(counted.textContent.trim()).toBe('Есть правки · 2')
  mounted.unmount()
  const labelled = await chip({ status: 'published', label: 'Онлайн', count: 3 })
  expect(labelled.textContent.trim()).toBe('Онлайн · 3')
})
