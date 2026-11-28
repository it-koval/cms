// SPEC 3.2: the built-in palette of tokens.css is what the server makes for the default theme (the same fixture is checked in PHP by AdminThemeDefaultsTest),
// and the new --itk-* variables of SPEC 3.1 are there (mobile first, the finger sizes by default).
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const css = readFileSync('src/styles/tokens.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const fixture = JSON.parse(readFileSync('../packages/cms/tests/Fixtures/admin-theme-defaults.json', 'utf8'))

/** Top-level blocks as { head, body }: `:root{…}` and `@media …{…}` (nested blocks stay inside the body). */
function blocks(text) {
  const out = []
  let depth = 0
  let start = 0
  let head = ''
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '{') {
      if (depth === 0) { head = text.slice(start, i).trim(); start = i + 1 }
      depth++
    } else if (text[i] === '}') {
      depth--
      if (depth === 0) { out.push({ head, body: text.slice(start, i) }); start = i + 1 }
    }
  }
  return out
}
const declarations = (body) => Object.fromEntries([...body.matchAll(/(--[\w-]+)\s*:\s*([^;]+?)\s*(?:;|$)/g)].map((m) => [m[1], m[2]]))

const root = Object.assign({}, ...blocks(css).filter((b) => b.head === ':root').map((b) => declarations(b.body)))
const media = (condition) => blocks(css).filter((b) => b.head === `@media ${condition}`).flatMap((b) => blocks(b.body)).filter((b) => b.head === ':root').map((b) => declarations(b.body))

describe('tokens.css and the server theme', () => {
  it('declares every variable of the default theme in :root with the same value', () => {
    const wrong = Object.entries(fixture).filter(([name, value]) => root[name] !== value).map(([name, value]) => `${name}: ${root[name]} (server: ${value})`)
    expect(wrong).toEqual([])
  })

  it('has the whole ladders --brand-50..950 and --accent-50..950', () => {
    for (const step of [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]) {
      expect(root[`--brand-${step}`]).toBe(fixture[`--brand-${step}`])
      expect(root[`--accent-${step}`]).toBe(fixture[`--accent-${step}`])
    }
  })
})

describe('the variables of the preset and the sizes (SPEC 3.1)', () => {
  it('the colors: the mask as the old .scrim, the disabled color as the old disabled field, white ink on --red', () => {
    expect(root['--itk-mask-background']).toBe('rgba(10,24,32,.42)')
    expect(root['--itk-disabled-color']).toBe('#6E7D87')
    expect(root['--itk-danger-ink']).toBe('#fff')
  })

  it('mobile first: by default 44 px buttons, 44 px fields and 16 px text', () => {
    expect([root['--itk-btn-h'], root['--itk-btn-sm-h'], root['--itk-field-h'], root['--itk-field-fs']]).toEqual(['44px', '44px', '44px', '16px'])
  })

  it('a mouse on a tablet and a desktop: buttons 34/28 px, fields 36 px with the base text, on the opposite of the finger condition of responsive.css', () => {
    const [desktop] = media('(min-width:1200px),(min-width:768px) and (pointer:fine)')
    expect(desktop).toEqual({ '--itk-btn-h': '34px', '--itk-btn-sm-h': '28px', '--itk-field-h': '36px', '--itk-field-fs': 'var(--t-base)' })
    expect(readFileSync('src/styles/responsive.css', 'utf8')).toContain('@media (max-width:767px),(max-width:1199px) and (pointer:coarse){')
  })
})
