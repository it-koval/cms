// The plugin of vite.config.js that keeps one font file of PrimeIcons (SPEC 13.6, F6) and puts its CSS into the layer primevue.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { primeIconsFont } from '../vite.config.js'

const css = readFileSync('node_modules/primeicons/primeicons.css', 'utf8')
const run = (id, code = css) => primeIconsFont().transform(code, id)

describe('primeIconsFont', () => {
  it('leaves other files alone', () => {
    expect(run('/x/src/styles/base.css')).toBeNull()
    expect(run('/x/node_modules/other/primeicons.css')).toBeNull()
  })

  it('keeps only the woff2 source in @font-face, and wraps the whole file in @layer primevue', () => {
    const { code } = run('/x/node_modules/primeicons/primeicons.css')
    const face = /@font-face\s*\{[^}]*\}/.exec(code)[0]
    expect(face.match(/url\(/g)).toHaveLength(1)
    expect(face).toContain("url('./fonts/primeicons.woff2') format('woff2')")
    expect(face).toContain("font-family: 'primeicons'")
    expect(face).toContain('font-display: block')
    for (const gone of ['.eot', '.woff\'', '.ttf', '.svg']) expect(code).not.toContain(`primeicons${gone}`)
    expect(code.startsWith('@layer primevue {')).toBe(true)
    expect(code).toContain('.pi-plus:before')
    expect(code.trimEnd().endsWith('}')).toBe(true)
  })

  it('works with a query string on the id, and fails loudly on a file without @font-face (a new version of the package)', () => {
    expect(run('/x/node_modules/primeicons/primeicons.css?used').code).toContain('@layer primevue')
    expect(() => run('/x/node_modules/primeicons/primeicons.css', '.pi{}')).toThrow(/@font-face/)
  })
})
