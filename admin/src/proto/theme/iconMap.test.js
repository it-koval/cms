// SPEC 13.2: the table "our name -> PrimeIcons class" is complete and true against icons.js and node_modules/primeicons/primeicons.css, and the font files travel with the CSS.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ICONS } from '@/components/ui/icons.js'
import { ICON_MAP } from './iconMap.js'
import { ROOT } from './testSite.js'

const css = readFileSync(`${ROOT}node_modules/primeicons/primeicons.css`, 'utf8')
const classes = new Set([...css.matchAll(/^\.(pi-[a-z0-9-]+)(?::before)?\s*[{,]/gm)].map((m) => m[1]))

describe('icon table', () => {
  it('lists every name of icons.js, and only those', () => {
    expect(Object.keys(ICON_MAP).sort()).toEqual(Object.keys(ICONS).sort())
  })

  it('PrimeIcons 7.0.0 is installed with 300+ classes', () => {
    expect(JSON.parse(readFileSync(`${ROOT}node_modules/primeicons/package.json`, 'utf8')).version).toBe('7.0.0')
    expect(classes.size).toBeGreaterThan(300)
  })

  it('every class of the table exists in primeicons.css', () => {
    const missing = Object.entries(ICON_MAP).filter(([, v]) => v.pi && !classes.has(v.pi)).map(([name, v]) => `${name} -> ${v.pi}`)
    expect(missing).toEqual([])
  })

  it('every "nearest" suggestion that names a class names a real one', () => {
    const bad = Object.entries(ICON_MAP).filter(([, v]) => v.approx && /^pi-[a-z0-9-]+$/.test(v.approx) && !classes.has(v.approx))
    expect(bad).toEqual([])
  })

  it('names without an analog (stay SVG, exception I2prime): 11', () => {
    const none = Object.entries(ICON_MAP).filter(([, v]) => !v.pi).map(([name]) => name).sort()
    expect(none).toEqual(['bold', 'crop', 'enter', 'grip', 'italic', 'layers', 'listOl', 'panelL', 'redo', 'rows', 'unlink'].sort())
  })

  it('the same PrimeIcons class serves several of our names where our own icons were duplicates (menu/more2, pages/doc, external/external2)', () => {
    expect([ICON_MAP.menu.pi, ICON_MAP.more2.pi]).toEqual(['pi-bars', 'pi-bars'])
    expect([ICON_MAP.pages.pi, ICON_MAP.doc.pi]).toEqual(['pi-file', 'pi-file'])
    expect([ICON_MAP.external.pi, ICON_MAP.external2.pi]).toEqual(['pi-external-link', 'pi-external-link'])
  })
})

describe('font files of primeicons.css', () => {
  const urls = [...css.matchAll(/url\('([^']+)'\)/g)].map((m) => m[1].replace(/[?#].*$/, ''))

  it('@font-face lists eot, woff2, woff, ttf and svg, all relative to the CSS (Vite emits each into the bundle: no external request)', () => {
    expect([...new Set(urls)].sort()).toEqual(['./fonts/primeicons.eot', './fonts/primeicons.svg', './fonts/primeicons.ttf', './fonts/primeicons.woff', './fonts/primeicons.woff2'])
    expect(urls.every((u) => u.startsWith('./'))).toBe(true)
    expect(css).not.toMatch(/https?:\/\//)
  })

  it('every file exists in node_modules; sizes are above Vite assetsInlineLimit (4 KiB), so each stays a separate hashed file in the build', () => {
    const sizes = Object.fromEntries([...new Set(urls)].map((u) => [u.replace('./fonts/', ''), readFileSync(`${ROOT}node_modules/primeicons/${u.slice(2)}`).length]))
    for (const [file, size] of Object.entries(sizes)) expect(size, file).toBeGreaterThan(4096)
  })
})
