// @vitest-environment jsdom
// P1, SPEC 3.4.4: no JS function of @primeuix/themes (dist/aura/*) or @primeuix/styled reads a token value as a hex color while the theme is made.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import * as styled from '@primeuix/styled'
import { ROOT } from './testSite.js'

const walk = (dir, out = []) => {
  for (const name of readdirSync(dir)) {
    const path = `${dir}/${name}`
    if (statSync(path).isDirectory()) walk(path, out)
    else if (/\.(mjs|js|vue)$/.test(name)) out.push(path)
  }
  return out
}

const styledSource = () => readFileSync(`${ROOT}node_modules/@primeuix/styled/dist/index.mjs`, 'utf8')

describe('hex-reading functions of @primeuix/styled', () => {
  it('exist (palette, mix, shade, tint parse #rrggbb) and silently give garbage for var(--x): they must never see our tokens', () => {
    for (const name of ['palette', 'mix', 'shade', 'tint']) expect(typeof styled[name], name).toBe('function')
    const ladder = styled.palette('var(--brand)')
    expect(ladder[500]).not.toBe('var(--brand)')
    expect(ladder[500]).toMatch(/^#0+[0-9a-f]*$/) // black-ish nonsense, no exception
    expect(styled.mix('var(--brand)', '#ffffff', 50)).toMatch(/^#[0-9a-f]{6}$/)
  })

  it('nobody calls palette(): mix, shade and tint are reachable only through it', () => {
    const src = styledSource()
    const exported = /export\{([^}]*)\}/.exec(src)[1]
    const alias = Object.fromEntries(['palette', 'mix', 'shade', 'tint'].map((n) => [n, new RegExp(`(\\w+) as ${n}\\b`).exec(exported)[1]]))
    const calls = (n) => (src.match(new RegExp(`[^\\w$.]${alias[n]}\\(`, 'g')) || []).length
    expect(calls('palette')).toBe(0) // no call site inside the package (the public updatePrimaryPalette takes a ready palette object)
    expect([calls('mix'), calls('shade'), calls('tint')]).toEqual([2, 1, 1]) // mix: inside shade and tint; shade and tint: inside palette
  })

  it('no file of primevue, @primevue/*, @primeuix/themes, @primeuix/styles, @primeuix/utils imports them', () => {
    const importing = []
    for (const dir of ['primevue', '@primevue', '@primeuix/themes/dist', '@primeuix/styles', '@primeuix/utils']) {
      for (const file of walk(`${ROOT}node_modules/${dir}`)) {
        if (/import[^;]*\b(palette|shade|tint|mix)\b[^;]*from\s*["']@primeuix\/(styled|themes)["']/.test(readFileSync(file, 'utf8'))) importing.push(file)
      }
    }
    expect(importing).toEqual([])
  })
})

describe('Aura component sources', () => {
  it('dist/aura/* hold token objects only: no call of a color function, colors are strings (hex, {token}, color-mix)', () => {
    const files = walk(`${ROOT}node_modules/@primeuix/themes/dist/aura`).filter((f) => f.endsWith('index.mjs'))
    expect(files.length).toBeGreaterThan(60)
    const calling = files.filter((f) => /\b(palette|shade|tint)\s*\(|parseInt\(|\.toString\(16\)|hexToRgb|toRGB/.test(readFileSync(f, 'utf8')))
    expect(calling).toEqual([])
  })
})
