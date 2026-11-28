import { expect, it } from 'vitest'
import matrix from './MatrixView.vue?raw'
import item from '@/views/CollectionItemView.vue?raw'
import list from './CollectionList.vue?raw'
import prime from '@/styles/prime.css?raw'

const mobileBlock = (src) => (src.match(/@media \(max-width: 767px\) \{[\s\S]*?\n\}/g) || []).join('\n')

it('puts the main action of the matrix first and full width on a phone', () => {
  const css = mobileBlock(matrix)
  expect(css).toMatch(/\.page-h \.actions \.act-main \{[^}]*order: -1;[^}]*flex: 1 1 100%/)
  expect(css).toMatch(/\.act-main \.p-button \{ flex: 1; \}/)
  expect(matrix).toContain('class="act-main"')
})

it('keeps the neighbouring screens and the global sheet unchanged', () => {
  expect(mobileBlock(item)).toMatch(/\.act-main \{ order: -1; flex: 1 1 100%/)
  expect(mobileBlock(list)).toMatch(/\.cl-add \{ flex: 1 1 100%; align-items: stretch; order: -1; \}/)
  expect(prime).not.toMatch(/\.act-main/)
})
