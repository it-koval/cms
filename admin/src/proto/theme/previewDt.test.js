// @vitest-environment jsdom
// P1, SPEC 3.5 and U6: components with `dt` inside .th-prev follow the DRAFT variables set on the container; the same components without `dt` keep the saved theme.
// Here the emitted CSS is resolved with the CSS rules (scoped [pcN] blocks declared on the component itself); the real browser check is on the page (checkPreview).
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { customProp, documentRules, parseColor, sameColor } from './cssResolve.js'
import DtPreview from './DtPreview.vue'
import { mountProto } from '../testing.js'
import { flushPromises } from '../flush.js'
import { BRANDS, siteVars } from './siteTheme.js'
import { previewTokens } from './previewTokens.js'
import './testSite.js'

const SAVED = { brand: BRANDS.default, accent: '#C8217A', radius: 6 }
const DRAFT = { brand: BRANDS.purple, accent: '#1B7545', radius: 16 }

let mounted
let rules
let box
const applied = []
beforeAll(async () => {
  for (const [k, v] of Object.entries(siteVars(SAVED))) { document.documentElement.style.setProperty(k, v); applied.push(k) }
  mounted = await mountProto(DtPreview, { props: { draft: DRAFT } })
  await flushPromises()
  rules = documentRules()
  box = mounted.el.querySelector('.th-prev')
})
afterAll(() => { mounted?.unmount(); applied.forEach((k) => document.documentElement.style.removeProperty(k)) })

const prop = (el, name) => customProp(el, name, { rules })
const color = (el, name) => parseColor(prop(el, name))
const q = (sel) => box.querySelector(sel)

describe('theme preview through dt (SPEC 3.5)', () => {
  it('the container carries the draft variables and is aria-hidden and inert', () => {
    expect(box.getAttribute('aria-hidden')).toBe('true')
    expect(box.hasAttribute('inert')).toBe(true)
    expect(prop(box, '--brand')).toBe(DRAFT.brand)
    expect(prop(document.documentElement, '--brand')).toBe(SAVED.brand)
  })

  it.each([
    ['Button primary background', '[data-prev="btn-primary"]', '--p-button-primary-background', '--brand'],
    ['Button primary text', '[data-prev="btn-primary"]', '--p-button-primary-color', '--brand-ink'],
    ['Button primary hover', '[data-prev="btn-primary"]', '--p-button-primary-hover-background', '--cy-d'],
    ['Button primary pressed', '[data-prev="btn-primary"]', '--p-button-primary-active-background', '--cy-dd'],
    ['Button secondary border', '[data-prev="btn-secondary"]', '--p-button-outlined-secondary-border-color', '--hair'],
    ['Button text color', '[data-prev="btn-text"]', '--p-button-text-primary-color', '--brand-text'],
    ['Button text hover', '[data-prev="btn-text"]', '--p-button-text-primary-hover-background', '--cy-50'],
    ['Tag primary background', '[data-prev="tag-primary"]', '--p-tag-primary-background', '--cy'],
    ['Tag primary text', '[data-prev="tag-primary"]', '--p-tag-primary-color', '--brand-ink'],
    ['Badge background', '[data-prev="badge"]', '--p-badge-primary-background', '--accent'],
    ['Badge text', '[data-prev="badge"]', '--p-badge-primary-color', '--accent-ink'],
    ['Message info background', '[data-prev="msg-info"]', '--p-message-info-background', '--cy-50'],
    ['Message info text', '[data-prev="msg-info"]', '--p-message-info-color', '--cy-dd'],
    ['InputText border', '[data-prev="input"]', '--p-inputtext-border-color', '--ctl'],
  ])('%s takes the DRAFT value of %s', (_, sel, token, site) => {
    const el = q(sel)
    expect(el, sel).toBeTruthy()
    expect(sameColor(color(el, token), color(box, site)), `${token} = ${prop(el, token)}, draft ${site} = ${prop(box, site)}`).toBe(true)
  })

  it('radius of the previewed Button and InputText is the draft radius (16px), not the saved one (6px)', () => {
    expect(prop(q('[data-prev="btn-primary"]'), '--p-button-border-radius')).toBe('16px')
    expect(prop(q('[data-prev="input"]'), '--p-inputtext-border-radius')).toBe('16px')
    expect(prop(document.documentElement, '--p-button-border-radius')).toBe('6px')
  })

  it('WITHOUT dt a component keeps the saved theme: the control Button shows the saved brand, not the draft (why dt is needed)', () => {
    const control = q('[data-prev="btn-control"]')
    expect(sameColor(color(control, '--p-button-primary-background'), color(document.documentElement, '--brand'))).toBe(true)
    expect(sameColor(color(control, '--p-button-primary-background'), color(box, '--brand'))).toBe(false)
  })

  it('each dt reaches the component as a scoped block on the component, with var() references only (no resolved hex)', () => {
    const scoped = rules.filter((r) => /^\[pc\d+\]$/.test(r.selector))
    expect(scoped.length).toBeGreaterThanOrEqual(8)
    for (const r of scoped) for (const v of Object.values(r.decls)) expect(v, r.selector).not.toMatch(/#[0-9a-f]{3,8}\b/i)
  })

  it('previewTokens() is built from the preset table: the Button secondary and text values are the preset values', () => {
    const t = previewTokens()
    expect(t.button.secondary.colorScheme.light.outlined.secondary.borderColor).toBe('var(--hair)')
    expect(t.button.text.colorScheme.light.text.primary.color).toBe('var(--brand-text)')
    expect(t.tag.primary.colorScheme.light.primary.background).toBe('var(--cy)')
    expect(t.badge.colorScheme.light.primary.background).toBe('var(--accent)')
  })
})
