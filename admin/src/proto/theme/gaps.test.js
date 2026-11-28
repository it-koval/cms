// @vitest-environment jsdom
// P1, SPEC 3.1 "Общее правило": tokens of the components we use that still point at Aura's built-in palettes (red, green, sky, ...) after our overrides.
// The SPEC lists the overrides it wants; this test lists what remains, so the list in REPORT.md is checked, not remembered.
import { describe, expect, it } from 'vitest'
import { ItkPreset } from '../preset.js'
import { GAP_FIX } from './gapFix.js'

const PALETTE = /\{(red|green|orange|sky|purple|blue|yellow|emerald|teal|cyan|indigo|violet|fuchsia|pink|rose|amber|lime|slate|gray|zinc|neutral|stone)\.\d+\}/
const leaves = (obj, path = []) => Object.entries(obj).flatMap(([k, v]) => (v && typeof v === 'object' ? leaves(v, [...path, k]) : [[[...path, k].join('.'), v]]))

// the variants our admin uses (SPEC 4.1): everything else of the same component is unused (Button success/info/warn/help/contrast, Tag contrast, ...)
const USED = {
  button: ['root.primary', 'root.danger', 'outlined.primary', 'outlined.secondary', 'outlined.danger', 'text.primary', 'text.secondary', 'text.danger', 'link'],
  tag: ['primary', 'secondary', 'danger', 'success', 'warn', 'info'],
  badge: ['primary'],
  message: ['error', 'success', 'warn', 'info'],
  toast: ['error', 'success', 'warn', 'info'],
  togglebutton: [''],
  toggleswitch: [''],
  progressbar: [''],
}

/** [component, path inside colorScheme.light, value] of the tokens left on a built-in palette. */
function leftovers(components = ItkPreset.components) {
  const out = []
  for (const [component, variants] of Object.entries(USED)) {
    const light = components[component].colorScheme?.light || {}
    for (const [path, value] of leaves(light)) {
      if (PALETTE.test(String(value)) && variants.some((v) => v === '' || path === v || path.startsWith(`${v}.`))) out.push(`${component}: ${path} = ${value}`)
    }
  }
  return out
}

const merge = (a, b) => {
  const out = { ...a }
  for (const [k, v] of Object.entries(b)) out[k] = v && typeof v === 'object' && out[k] && typeof out[k] === 'object' ? merge(out[k], v) : v
  return out
}

describe('palette references left in the components we use (light scheme)', () => {
  it('47 tokens after the SPEC 3.1 table: 3 of Button (danger pressed border, danger focus ring, text danger pressed), 28 of Message, 16 of Toast', () => {
    const list = leftovers()
    const by = (c) => list.filter((l) => l.startsWith(`${c}:`)).length
    expect({ button: by('button'), message: by('message'), toast: by('toast'), tag: by('tag'), badge: by('badge') }).toEqual({ button: 3, message: 28, toast: 16, tag: 0, badge: 0 })
    expect(list).toContain('message: error.borderColor = {red.200}')
    expect(list).toContain('button: text.danger.activeBackground = {red.100}')
  })

  it('the proposal in gapFix.js closes the list and uses only var(), color-mix() and shadows made of them', () => {
    const fixed = { ...ItkPreset.components }
    for (const c of Object.keys(GAP_FIX)) fixed[c] = merge(fixed[c], GAP_FIX[c])
    const after = leftovers(fixed)
    const values = Object.values(GAP_FIX).flatMap((c) => leaves(c)).map(([, v]) => v)
    expect(after).toEqual([])
    expect(values.every((v) => /^(var\(--[\w-]+\)|color-mix\(in srgb, var\(--[\w-]+\)( \d+%)?, (var\(--[\w-]+\)|transparent)( \d+%)?\)|0px 4px 8px 0px color-mix\(.*\))$/.test(v))).toBe(true)
  })
})
