// SPEC 3.1: the preset is Aura on the variables of the site theme. No literal theme colors, every variable it names exists, no token of a component we use is left on a built-in palette.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import Aura from '@primeuix/themes/aura'
import { ItkPreset, PRESET_VARS, previewTokens } from './preset.js'

const isObject = (value) => value && typeof value === 'object' && !Array.isArray(value)
/** Leaves of `obj` as [path, value]. */
const leaves = (obj, path = []) => Object.entries(obj).flatMap(([k, v]) => (isObject(v) ? leaves(v, [...path, k]) : [[[...path, k].join('.'), v]]))
const at = (obj, path) => path.split('.').reduce((o, k) => o?.[k], obj)

const tokensCss = readFileSync('src/styles/tokens.css', 'utf8')
const fixture = JSON.parse(readFileSync('../packages/cms/tests/Fixtures/admin-theme-defaults.json', 'utf8'))
const declared = new Set([...tokensCss.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]).concat(Object.keys(fixture)))

/** The leaves of the preset that differ from plain Aura: what we wrote, not what Aura ships. */
const aura = Object.fromEntries(leaves(Aura))
const ours = leaves(ItkPreset).filter(([path, value]) => aura[path] !== value)

const COLOR_FORM = [
  /^var\(--[\w-]+\)$/,
  /^\{[\w.]+\}$/,
  /^color-mix\(in srgb, var\(--[\w-]+\)( \d+%)?, (var\(--[\w-]+\)|transparent)( \d+%)?\)$/,
]
const RADIUS_FORM = [/^var\(--[\w-]+\)$/, /^\{[\w.]+\}$/, /^0$/, /^max\(0px, calc\(var\(--[\w-]+\) - \d+px\)\)$/]
const isRadius = (path) => /borderRadius/.test(path)
/** The tokens that hold one color (the others are lengths, shadows made of a color and lengths, or keywords). */
const isColor = (path) => /(color|background)$/i.test(path) && !isRadius(path)

describe('what the preset sets', () => {
  it('is not empty: the primitives, the semantic tokens and the components of the SPEC', () => {
    expect(ours.length).toBeGreaterThan(150)
    expect(ours.some(([p]) => p === 'primitive.borderRadius.md')).toBe(true)
    expect(ours.some(([p]) => p === 'semantic.colorScheme.light.primary.color')).toBe(true)
    expect(ours.some(([p]) => p === 'components.button.colorScheme.light.root.danger.background')).toBe(true)
  })

  it('every color is var(--name), a {token} of PrimeVue or color-mix(in srgb, var(--a) N%, var(--b))', () => {
    const colors = ours.filter(([path]) => isColor(path))
    expect(colors.length).toBeGreaterThan(100)
    expect(colors.filter(([, value]) => !COLOR_FORM.some((re) => re.test(String(value))))).toEqual([])
  })

  it('every radius is var(--name), a {token}, 0 or max(0px, calc(var(--name) - Npx))', () => {
    const radii = ours.filter(([path]) => isRadius(path))
    expect(radii.map(([p]) => p)).toEqual(expect.arrayContaining(['primitive.borderRadius.xs', 'primitive.borderRadius.sm', 'primitive.borderRadius.md', 'primitive.borderRadius.lg', 'primitive.borderRadius.xl', 'components.card.root.borderRadius']))
    expect(at(ItkPreset, 'primitive.borderRadius.none')).toBe('0') // equal to Aura's own value, so not among "ours"
    expect(radii.filter(([, value]) => !RADIUS_FORM.some((re) => re.test(String(value))))).toEqual([])
  })

  it('has no hex, rgb or hsl literal anywhere in what we set', () => {
    expect(ours.filter(([, value]) => /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i.test(String(value)))).toEqual([])
  })

  it('every --name it uses is declared in tokens.css or in the fixture of the server theme', () => {
    expect(PRESET_VARS.filter((name) => !declared.has(name))).toEqual([])
    expect(PRESET_VARS.length).toBeGreaterThan(40)
  })

  it('PRESET_VARS lists every variable of the preset, and the three new --itk-* ones among them', () => {
    const used = new Set(ours.flatMap(([, v]) => [...String(v).matchAll(/var\((--[\w-]+)\)/g)].map((m) => m[1])))
    expect([...used].filter((name) => !PRESET_VARS.includes(name))).toEqual([])
    for (const name of ['--itk-mask-background', '--itk-disabled-color', '--itk-danger-ink']) expect(PRESET_VARS).toContain(name)
  })

  it('every component token we set exists in Aura at the same path (a typo would add a token nothing reads)', () => {
    const unknown = ours.filter(([path]) => path.startsWith('components.')).filter(([path]) => at(Aura, path) === undefined).map(([path]) => path)
    expect(unknown).toEqual([])
  })
})

describe('the palettes of Aura (SPEC 3.1, the general rule)', () => {
  const PALETTE = /\{(red|green|orange|sky|purple|blue|yellow|emerald|teal|cyan|indigo|violet|fuchsia|pink|rose|amber|lime|slate|gray|zinc|neutral|stone)\.\d+\}/
  // the variants the admin uses (SPEC 4.1); the others of the same components (Button success/info/warn/help/contrast, Tag contrast, ...) are never drawn
  const USED = {
    button: ['root.primary', 'root.secondary', 'root.danger', 'outlined.primary', 'outlined.secondary', 'outlined.danger', 'text.primary', 'text.secondary', 'text.danger', 'link'],
    tag: ['primary', 'secondary', 'danger', 'success', 'warn', 'info'],
    badge: ['primary'],
    message: ['error', 'success', 'warn', 'info'],
    toast: ['error', 'success', 'warn', 'info'],
    togglebutton: [''],
    toggleswitch: [''],
    progressbar: [''],
  }
  const left = (components) => Object.entries(USED).flatMap(([component, variants]) => leaves(components[component].colorScheme?.light || {})
    .filter(([path, value]) => PALETTE.test(String(value)) && variants.some((v) => v === '' || path === v || path.startsWith(`${v}.`)))
    .map(([path, value]) => `${component}: ${path} = ${value}`))

  it('no token of a component we use refers to a built-in palette of Aura any more', () => {
    expect(left(ItkPreset.components)).toEqual([])
  })

  it('the 47 tokens of Button danger, Message and Toast were such references in plain Aura (the preset closes exactly those)', () => {
    const before = left(Aura.components)
    const by = (c) => before.filter((l) => l.startsWith(`${c}:`)).length
    expect(by('button')).toBeGreaterThanOrEqual(3)
    expect(by('message')).toBeGreaterThanOrEqual(28)
    expect(by('toast')).toBeGreaterThanOrEqual(16)
  })
})

describe('previewTokens() (SPEC 3.5)', () => {
  const tokens = previewTokens()
  const all = leaves(tokens)

  it('has the dt of Button (primary, secondary, text), Tag, Badge, InputText and Message', () => {
    expect(Object.keys(tokens).sort()).toEqual(['badge', 'button', 'inputtext', 'message', 'tag'])
    expect(Object.keys(tokens.button).sort()).toEqual(['primary', 'secondary', 'text'])
  })

  it('every value refers to a variable of the theme again (so it takes the draft set on .th-prev), in the allowed forms', () => {
    expect(all.filter(([path]) => isColor(path)).filter(([, value]) => !COLOR_FORM.some((re) => re.test(String(value))))).toEqual([])
    expect(all.filter(([path]) => isRadius(path)).filter(([, value]) => !RADIUS_FORM.some((re) => re.test(String(value))))).toEqual([])
    expect(all.filter(([, value]) => /#[0-9a-f]{3,8}\b|rgba?\(/i.test(String(value)))).toEqual([])
    expect(all.every(([, value]) => /var\(--|^none$/.test(String(value)))).toBe(true)
    expect(all.flatMap(([, v]) => [...String(v).matchAll(/var\((--[\w-]+)\)/g)].map((m) => m[1])).filter((name) => !declared.has(name))).toEqual([])
  })
})
