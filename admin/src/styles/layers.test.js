// SPEC 3.3: the order of the CSS layers. The source files and the build of the same run (`make admin-build` goes before `make test-admin`).
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { LAYER_ORDER } from '@/primevue/install.js'

const STATEMENT = `@layer ${LAYER_ORDER};`
const BUILD = '../packages/cms/public/admin'
const squeeze = (text) => text.replace(/\s*,\s*/g, ', ').replace(/\s+/g, ' ').trim()

/** The CSS without comments, `@font-face` blocks and whitespace noise: what comes first is the first real instruction. */
const firstInstruction = (css) => squeeze(css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@font-face\s*\{[^}]*\}/g, '')).split(/(?<=;)|(?<=\})/)[0].trim()

/** Names of the top-level blocks of a CSS text: `@layer itk-admin`, `@layer itk-reset`, ... and the other things that stand outside a layer. */
function topLevel(css) {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const heads = []
  let depth = 0
  let start = 0
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '{') { if (depth === 0) heads.push(squeeze(text.slice(start, i))); depth++ }
    else if (text[i] === '}') { depth--; if (depth === 0) start = i + 1 }
    else if (text[i] === ';' && depth === 0) { heads.push(squeeze(text.slice(start, i + 1))); start = i + 1 }
  }
  return heads
}

describe('the source', () => {
  it('layers.css starts with the statement and install.js gives PrimeVue the same order', () => {
    expect(squeeze(firstInstruction(readFileSync('src/styles/layers.css', 'utf8')))).toBe(STATEMENT)
    expect(readFileSync('src/primevue/install.js', 'utf8')).toContain(`'${LAYER_ORDER}'`)
    expect(LAYER_ORDER).toBe('itk-reset, primevue, itk-admin, itk-plugins')
  })

  it('main.js imports layers.css first of the styles (and before everything else)', () => {
    const imports = [...readFileSync('src/main.js', 'utf8').matchAll(/^import '([^']+)'/gm)].map((m) => m[1])
    expect(imports[0]).toBe('./styles/layers.css')
    expect(imports.indexOf('./styles/layers.css')).toBeLessThan(imports.indexOf('./styles/tokens.css'))
  })

  it.each([
    ['src/styles/reset.css', '@layer itk-reset'],
    ['src/styles/base.css', '@layer itk-admin'],
    ['src/styles/views.css', '@layer itk-admin'],
    ['src/styles/editor.css', '@layer itk-admin'],
    ['src/styles/responsive.css', '@layer itk-admin'],
    ['src/styles/richtext.css', '@layer itk-admin'],
    ['src/styles/prime.css', '@layer itk-admin'],
    ['src/components/ui/readOnly.css', '@layer itk-admin'],
  ])('%s is one %s block and nothing outside it', (file, head) => {
    expect(topLevel(readFileSync(file, 'utf8'))).toEqual([head])
  })

  it('tokens.css stays outside the layers (only variables)', () => {
    const text = readFileSync('src/styles/tokens.css', 'utf8')
    expect(topLevel(text).some((h) => h.startsWith('@layer'))).toBe(false)
    expect(text.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/(^|[}\s])\.[a-z]/) // no class rules
  })
})

describe.skipIf(!existsSync(`${BUILD}/.vite/manifest.json`))('the build of this run', () => {
  const manifest = existsSync(`${BUILD}/.vite/manifest.json`) ? JSON.parse(readFileSync(`${BUILD}/.vite/manifest.json`, 'utf8')) : {}
  const entry = manifest['index.html']

  it('the first instruction of the CSS of index.html is the layer statement', () => {
    expect(entry.css.length).toBeGreaterThan(0)
    const css = entry.css.map((file) => readFileSync(`${BUILD}/${file}`, 'utf8')).join('\n')
    expect(firstInstruction(css)).toBe(STATEMENT)
  })

  it('the chunk primevue exists, and the messages of PrimeVue are inside the chunks of the languages', () => {
    const chunks = Object.values(manifest)
    expect(chunks.some((c) => c.name === 'primevue' && c.file.endsWith('.js'))).toBe(true)
    for (const code of ['en', 'ru', 'kk']) {
      const chunk = chunks.find((c) => c.name === `i18n-${code}`)
      expect(chunk, `i18n-${code}`).toBeTruthy()
      expect(readFileSync(`${BUILD}/${chunk.file}`, 'utf8')).toContain('monthNames')
    }
  })

  it('of the PrimeIcons font only woff2 is built, and its CSS is in the layer primevue', () => {
    const files = readdirSync(`${BUILD}/assets`)
    expect(files.filter((f) => /^primeicons.*\.(eot|svg|ttf|woff)$/.test(f))).toEqual([])
    expect(files.filter((f) => /^primeicons.*\.woff2$/.test(f))).toHaveLength(1)
    const css = files.filter((f) => f.endsWith('.css')).map((f) => readFileSync(`${BUILD}/assets/${f}`, 'utf8')).find((text) => text.includes('primeicons') && text.includes('.pi-'))
    expect(css).toBeTruthy()
    expect(css).toMatch(/@layer primevue\s*\{/)
    expect(css.match(/url\([^)]*primeicons[^)]*\)/g)).toHaveLength(1)
    expect(css).not.toMatch(/https?:\/\//)
  })
})
