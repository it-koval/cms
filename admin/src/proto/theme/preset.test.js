// @vitest-environment jsdom
// P1, SPEC 3.1: the preset is the table of SPEC 3.1, has no literal theme colors, and every variable it names exists.
import { describe, expect, it } from 'vitest'
import Aura from '@primeuix/themes/aura'
import { ItkPreset } from '../preset.js'
import { SPEC_TABLE, at } from './specTable.js'
import { siteVars } from './siteTheme.js'
import './testSite.js'

/** Leaves of `obj` as [path, value]. */
const leaves = (obj, path = []) => Object.entries(obj).flatMap(([k, v]) => (v && typeof v === 'object' ? leaves(v, [...path, k]) : [[[...path, k].join('.'), v]]))

/** The leaves our preset changed against plain Aura: what the executor wrote, not what Aura ships. */
const ours = () => {
  const aura = Object.fromEntries(leaves(Aura))
  return leaves(ItkPreset).filter(([path, value]) => aura[path] !== value)
}

describe('preset = SPEC 3.1', () => {
  it.each(SPEC_TABLE)('%s = %s', (path, expected) => {
    expect(at(ItkPreset, path)).toBe(expected)
  })

  it('has the table rows listed in specTable.js and nothing else of ours outside the table', () => {
    const listed = new Set(SPEC_TABLE.map(([p]) => p))
    const extra = ours().map(([p]) => p).filter((p) => !listed.has(p))
    expect(extra).toEqual([])
  })
})

describe('no literal theme colors (SPEC 3.1)', () => {
  const names = new Set(Object.keys(siteVars({ brand: '#0B5D80' })))
  const formOk = (value) =>
    /^var\(--[\w-]+\)$/.test(value) // var(--name)
    || /^\{[\w.]+\}$/.test(value) // {token} of PrimeVue
    || /^color-mix\(in srgb, var\(--[\w-]+\) \d+%, var\(--[\w-]+\)\)$/.test(value)
    || /^(0|none|transparent|\d+px|solid|2px)$/.test(value)
    || value === 'max(0px, calc(var(--r) - 4px))' || value === 'max(0px, calc(var(--r) - 2px))'
    || /^0 0 0 3px var\(--[\w-]+\)$/.test(value)

  it('every value we set has one of the allowed forms', () => {
    const bad = ours().filter(([, value]) => !formOk(String(value)))
    expect(bad).toEqual([])
  })

  it('every --name it uses is declared in tokens.css, the SPEC 3.1 block or the brand ladder', () => {
    const used = new Set(ours().flatMap(([, v]) => [...String(v).matchAll(/var\((--[\w-]+)\)/g)].map((m) => m[1])))
    const missing = [...used].filter((n) => !names.has(n))
    expect(missing).toEqual([])
    expect(used.size).toBeGreaterThan(30)
  })

  it('has no hex or rgb literal anywhere in what we set', () => {
    expect(ours().filter(([, v]) => /#[0-9a-f]{3,8}\b|rgba?\(/i.test(String(v)))).toEqual([])
  })
})
