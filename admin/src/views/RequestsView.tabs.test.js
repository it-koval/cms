import { expect, it } from 'vitest'
import source from './RequestsView.vue?raw'

const rule = (selector) => {
  const at = source.indexOf(selector)
  expect(at).toBeGreaterThan(-1)
  return source.slice(at, source.indexOf('}', at))
}

it('never cuts the Closed tab of the board on 320 and 375 px phones', () => {
  const css = rule('.rq-sheet :deep(.p-tab){')
  expect(css).toContain('white-space:nowrap')
  expect(css).toContain('flex:none')
  expect(css).toContain('max-width:none')
  expect(css).toContain('overflow:visible')
  // the rule stands on its own line, outside any media query
  expect(source).toMatch(/\n\.rq-sheet :deep\(\.p-tab\)\{/)
})

it('keeps the neighbouring card rule unchanged', () => {
  expect(rule('.rq-sheet :deep(.p-card-body){')).toContain('padding:0')
})
