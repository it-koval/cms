// @vitest-environment jsdom
// P1, SPEC 3.4.1-3.4.3 on real PrimeVue components in jsdom. jsdom cannot paint, so "computed" here means: the custom properties PrimeVue really emitted
// (<style data-primevue-style-id>) resolved by cssResolve.js with the CSS rules (declared where they are, inherited resolved). Computed styles of a real browser:
// the live panel on #/__proto/theme (browserChecks.js, results in REPORT.md).
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { contrast, customProp, documentRules, parseColor, radiusPx, sameColor, substitute } from './cssResolve.js'
import { BUTTONS, mountAll } from './mountAll.js'
import { SPEC_TABLE } from './specTable.js'
import { BRANDS, siteVars } from './siteTheme.js'
import './testSite.js'

let mounted
let root
let rules
const applied = new Set()

/** Sets the site theme on :root the way applyTheme does (inline custom properties). */
function setTheme(theme) {
  const vars = siteVars(theme)
  for (const [k, v] of Object.entries(vars)) { root.style.setProperty(k, v); applied.add(k) }
}

beforeAll(async () => {
  root = document.documentElement
  setTheme({ brand: BRANDS.default })
  mounted = await mountAll()
  rules = documentRules()
})
afterAll(() => { mounted?.unmount(); applied.forEach((k) => root.style.removeProperty(k)) })

const kebab = (s) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)

/** SPEC path in the preset -> name of the --p-* variable PrimeVue makes of it. */
function varName(path) {
  const parts = path.split('.')
  const head = parts.shift() // semantic | primitive | components
  let name = ''
  if (head === 'components') name = parts.shift()
  const rest = parts.filter((p, i) => !(p === 'colorScheme' || p === 'light' || (p === 'root' && i === 0) || (p === 'root' && parts[i - 1] === 'light')))
  return `--p-${[name, ...rest].filter(Boolean).map(kebab).join('-')}`
}

const probeEl = () => mounted.el.querySelector('[data-case="primary"]')
const resolveHere = (expr, el = probeEl()) => substitute(expr.replace(/\{([\w.]+)\}/g, (_, p) => `var(--p-${p.split('.').map(kebab).join('-')})`), (n) => customProp(el, n, { rules }))

const equal = (a, b) => {
  try { return sameColor(parseColor(a), parseColor(b)) } catch { return String(a).replace(/\s+/g, '') === String(b).replace(/\s+/g, '') }
}

describe('SPEC 3.4.1: every token of the SPEC 3.1 table reaches a --p-* variable and resolves to what the site variable resolves to', () => {
  // Rows whose Aura structure has no single --p variable of that name are listed here with the reason (none expected).
  for (const [name, brand] of Object.entries(BRANDS)) {
    it(`brand ${name} ${brand}`, () => {
      setTheme({ brand })
      const wrong = []
      for (const [path, specValue] of SPEC_TABLE) {
        const name2 = varName(path)
        const actual = customProp(probeEl(), name2, { rules })
        const expected = resolveHere(specValue)
        if (actual === null) wrong.push(`${path}: ${name2} is not declared`)
        else if (!equal(actual, expected)) wrong.push(`${path}: ${name2} = ${actual}, expected ${expected}`)
      }
      expect(wrong).toEqual([])
    })
  }
})

describe('SPEC 3.4.2: the theme changes without a reload, also for panels already open in body', () => {
  const tracked = [
    ['--p-button-primary-background', '--brand'],
    ['--p-button-primary-color', '--brand-ink'],
    ['--p-button-text-primary-color', '--brand-text'],
    ['--p-button-link-color', '--brand-text'],
    ['--p-primary-color', '--brand'],
    ['--p-highlight-background', '--cy-50'],
    ['--p-form-field-focus-border-color', '--cy'],
    ['--p-tag-primary-background', '--cy'],
    ['--p-badge-primary-background', '--accent'],
    ['--p-message-info-background', '--cy-50'],
    ['--p-toast-info-background', '--cy-50'],
    ['--p-toggleswitch-checked-background', '--brand'],
  ]

  it('after --brand and the rest are set on documentElement (applyTheme), every tracked token follows, in the page and in the Dialog in body', () => {
    const inPage = probeEl()
    const inDialog = document.body.querySelector('.p-dialog [data-case="in-dialog"]')
    expect(inDialog).toBeTruthy()
    expect(document.body.querySelector('.p-dialog-mask')).toBeTruthy()
    for (const el of [inPage, inDialog]) {
      setTheme({ brand: BRANDS.default })
      const before = Object.fromEntries(tracked.map(([n]) => [n, customProp(el, n, { rules })]))
      setTheme({ brand: '#7a1fa2', accent: '#1B7545' })
      for (const [name, site] of tracked) {
        const after = customProp(el, name, { rules })
        expect(after, name).not.toBe(before[name])
        expect(equal(after, customProp(el, site, { rules })), `${name} follows ${site}`).toBe(true)
      }
    }
    setTheme({ brand: BRANDS.default })
  })

  it('the mask of the Dialog is --itk-mask-background and the form field disabled color is --itk-disabled-color', () => {
    const el = probeEl()
    expect(customProp(el, '--p-mask-background', { rules })).toBe('rgba(10,24,32,.42)')
    expect(customProp(el, '--p-form-field-disabled-color', { rules })).toBe('#6E7D87')
  })
})

describe('SPEC 3.4.3: radii follow --r (0, 6, 16)', () => {
  it.each([0, 6, 16])('--r %ipx', (r) => {
    setTheme({ brand: BRANDS.default, radius: r })
    const el = probeEl()
    const px = (name) => radiusPx(customProp(el, name, { rules }))
    expect(px('--p-border-radius-none')).toBe(0)
    expect(px('--p-border-radius-xs')).toBe(Math.max(0, r - 4))
    expect(px('--p-border-radius-sm')).toBe(Math.max(0, r - 2))
    expect(px('--p-border-radius-md')).toBe(r)
    expect(px('--p-border-radius-lg')).toBe(r + 4)
    expect(px('--p-border-radius-xl')).toBe(r + 4)
    expect(px('--p-button-border-radius')).toBe(r) // Button: form field radius = md
    expect(px('--p-form-field-border-radius')).toBe(r)
    expect(px('--p-card-border-radius')).toBe(r + 4)
    expect(px('--p-overlay-modal-border-radius')).toBe(r + 4) // Dialog: xl
    expect(px('--p-overlay-popover-border-radius')).toBe(r)
    expect(px('--p-tag-border-radius')).toBe(r) // content radius = md
    setTheme({ brand: BRANDS.default, radius: 6 })
  })
})

describe('SPEC 3.4.1: colors and contrast of Button states for dark, mid and light brands', () => {
  const css = (el, name) => parseColor(customProp(el, name, { rules }))
  // [case, text var, background var | site var, border var] per state; backgrounds that are transparent in Aura are the surface the button sits on
  const SURFACE = '--sheet'
  const states = (kind) => ({
    primary: [['', '--p-button-primary-color', '--p-button-primary-background'], ['hover', '--p-button-primary-hover-color', '--p-button-primary-hover-background'], ['active', '--p-button-primary-active-color', '--p-button-primary-active-background']],
    danger: [['', '--p-button-danger-color', '--p-button-danger-background'], ['hover', '--p-button-danger-hover-color', '--p-button-danger-hover-background'], ['active', '--p-button-danger-active-color', '--p-button-danger-active-background']],
    secondary: [['', '--p-button-outlined-secondary-color', SURFACE], ['hover', '--p-button-outlined-secondary-color', '--p-button-outlined-secondary-hover-background'], ['active', '--p-button-outlined-secondary-color', '--p-button-outlined-secondary-active-background']],
    text: [['', '--p-button-text-primary-color', SURFACE], ['hover', '--p-button-text-primary-color', '--p-button-text-primary-hover-background'], ['active', '--p-button-text-primary-color', '--p-button-text-primary-active-background']],
    link: [['', '--p-button-link-color', SURFACE], ['hover', '--p-button-link-hover-color', SURFACE], ['active', '--p-button-link-active-color', SURFACE]],
    'outlined-primary': [['', '--p-button-outlined-primary-color', SURFACE], ['hover', '--p-button-outlined-primary-color', '--p-button-outlined-primary-hover-background'], ['active', '--p-button-outlined-primary-color', '--p-button-outlined-primary-active-background']],
    'outlined-danger': [['', '--p-button-outlined-danger-color', SURFACE], ['hover', '--p-button-outlined-danger-color', '--p-button-outlined-danger-hover-background'], ['active', '--p-button-outlined-danger-color', '--p-button-outlined-danger-active-background']],
    'text-secondary': [['', '--p-button-text-secondary-color', SURFACE], ['hover', '--p-button-text-secondary-color', '--p-button-text-secondary-hover-background'], ['active', '--p-button-text-secondary-color', '--p-button-text-secondary-active-background']],
    'text-danger': [['', '--p-button-text-danger-color', SURFACE], ['hover', '--p-button-text-danger-color', '--p-button-text-danger-hover-background']],
  })[kind]

  // Pressed states that are known to fall under 4.5:1 for a mid or light brand (see REPORT.md, finding F3): the server makes --cy-dd as TEXT on --brand-50,
  // so it is a dark color, and --brand-ink on it is unreadable when the ink is dark; --brand-text is checked on white and --brand-50, not on --brand-100.
  const KNOWN_WEAK = ['primary active', 'text active', 'outlined-primary active']
  for (const [name, brand] of Object.entries(BRANDS)) {
    it(`text on background: 4.5:1 in the normal and hover states; pressed states as documented, brand ${name} ${brand}`, () => {
      setTheme({ brand })
      const el = probeEl()
      const under = css(el, '--sheet')
      const weak = []
      for (const kind of Object.keys(BUTTONS)) {
        for (const [state, text, bg] of states(kind)) {
          const fg = css(el, text)
          const back = css(el, bg)
          const ratio = contrast(fg, back.a < 1 ? contrastBase(back, under) : back)
          if (ratio < 4.5) weak.push(`${kind} ${state || 'normal'}`)
        }
      }
      expect(weak.filter((w) => !KNOWN_WEAK.includes(w))).toEqual([])
      if (name === 'default' || name === 'dark' || name === 'purple') expect(weak).toEqual([]) // dark brands have no weak state at all
    })
  }

  it('the pairs of SPEC 3.4.1 resolve to the site variables: primary, outlined secondary, danger, text, link', () => {
    setTheme({ brand: BRANDS.purple })
    const el = probeEl()
    const site = (n) => css(el, n)
    const same = (a, b) => sameColor(css(el, a), site(b))
    expect(same('--p-button-primary-background', '--brand')).toBe(true)
    expect(same('--p-button-primary-color', '--brand-ink')).toBe(true)
    expect(same('--p-button-outlined-secondary-color', '--ink')).toBe(true)
    expect(same('--p-button-outlined-secondary-border-color', '--hair')).toBe(true)
    expect(same('--p-button-danger-background', '--red')).toBe(true)
    expect(same('--p-button-danger-color', '--itk-danger-ink')).toBe(true)
    expect(same('--p-button-text-primary-color', '--brand-text')).toBe(true)
    expect(same('--p-button-link-color', '--brand-text')).toBe(true)
    // the hover color-mix of danger really is 85% red + 15% ink
    const mix = parseColor('color-mix(in srgb, #C62828 85%, #14181C)')
    expect(sameColor(css(el, '--p-button-danger-hover-background'), mix)).toBe(true)
    setTheme({ brand: BRANDS.default })
  })

  it('danger is white on --red at 5.6:1 (the SPEC figure)', () => {
    setTheme({ brand: BRANDS.default })
    const el = probeEl()
    expect(contrast(css(el, '--p-button-danger-color'), css(el, '--p-button-danger-background'))).toBeGreaterThan(5.5)
  })

  it('text on the page ground (--ground) is below 4.5:1 for a light brand: a finding (the server checks white and --brand-50)', () => {
    setTheme({ brand: BRANDS.light })
    const el = probeEl()
    const ratio = contrast(css(el, '--brand-text'), css(el, '--ground'))
    expect(ratio).toBeLessThan(4.5)
    setTheme({ brand: BRANDS.default })
  })
})

// transparent hover backgrounds (Aura color-mix(... transparent)) are painted over the surface; nothing of ours uses them, kept for the unlisted tokens
function contrastBase(back, under) {
  const a = back.a
  return { r: back.r * a + under.r * (1 - a), g: back.g * a + under.g * (1 - a), b: back.b * a + under.b * (1 - a), a: 1 }
}

describe('Tag, Badge, Message, Toast: text on background at least 4.5:1', () => {
  for (const [name, brand] of Object.entries(BRANDS)) {
    it(`brand ${name} ${brand}`, () => {
      setTheme({ brand })
      const el = probeEl()
      const c = (n) => parseColor(customProp(el, n, { rules }))
      const pairs = [
        ['tag primary', '--p-tag-primary-color', '--p-tag-primary-background'],
        ['tag secondary', '--p-tag-secondary-color', '--p-tag-secondary-background'],
        ['tag danger', '--p-tag-danger-color', '--p-tag-danger-background'],
        ['tag success', '--p-tag-success-color', '--p-tag-success-background'],
        ['tag warn', '--p-tag-warn-color', '--p-tag-warn-background'],
        ['tag info', '--p-tag-info-color', '--p-tag-info-background'],
        ['badge', '--p-badge-primary-color', '--p-badge-primary-background'],
        ['message error', '--p-message-error-color', '--p-message-error-background'],
        ['message success', '--p-message-success-color', '--p-message-success-background'],
        ['message warn', '--p-message-warn-color', '--p-message-warn-background'],
        ['message info', '--p-message-info-color', '--p-message-info-background'],
        ['toast error', '--p-toast-error-color', '--p-toast-error-background'],
        ['toast info', '--p-toast-info-color', '--p-toast-info-background'],
      ]
      const weak = pairs.map(([id, fg, bg]) => [id, contrast(c(fg), c(bg))]).filter(([, r]) => r < 4.5).map(([id, r]) => `${id}: ${r.toFixed(2)}:1`)
      expect(weak).toEqual([])
    })
  }
})
