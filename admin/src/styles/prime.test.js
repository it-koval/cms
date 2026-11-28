// Review of stage E1 (SPEC 3.1): checkbox, radio and switch get a 44x44 px tap area on the finger sizes only; the condition is the one of tokens.css.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const prime = readFileSync('src/styles/prime.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const tokens = readFileSync('src/styles/tokens.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

describe('prime.css: the tap area of checkbox, radio and switch', () => {
  const head = '@media (max-width:1199px) and (not ((min-width:768px) and (pointer:fine))){'
  const start = prime.indexOf(head)
  const end = prime.indexOf('\n  }', start)
  const block = start < 0 ? null : [prime.slice(start, end + 4), prime.slice(start + head.length, end)]

  it('has a media block that is the complement of the mouse condition of tokens.css', () => {
    expect(block).not.toBeNull()
    expect(tokens).toContain('@media (min-width:1200px),(min-width:768px) and (pointer:fine)')
  })

  it('makes the hidden input of each of the three 44x44 px and centers it on the box', () => {
    const css = block[1]
    for (const name of ['p-checkbox', 'p-radiobutton', 'p-toggleswitch']) expect(css, name).toContain(`.${name}-input`)
    expect(css).toMatch(/height:44px/)
    expect(css).toMatch(/width:44px/)
    expect(css).toContain('translate(-50%,-50%)')
  })

  it('does not touch the desktop: the 44 px input rules are only inside that media block, and everything stays in the itk-admin layer', () => {
    expect(prime.replace(block[0], '')).not.toMatch(/p-(checkbox|radiobutton|toggleswitch)-input/)
    expect(prime.trim().startsWith('@layer itk-admin{')).toBe(true)
  })
})

// Stage E2 (SPEC 7.2, 4.4.1 P1): the rules of the overlays of the core and the links inside the menus of PrimeVue.
describe('prime.css: overlays and menu links', () => {
  it('puts color:inherit on the links of the PrimeVue menus, hover and visited included: the global a{color} and a:hover{color} of base.css sit in the same layer and would win', () => {
    expect(prime).toMatch(/\.p-menu-item-link,\.p-menu-item-link:hover,\.p-menu-item-link:visited\{color:inherit\}/)
    expect(readFileSync('src/styles/base.css', 'utf8')).toMatch(/\na\{color:var\(--brand-text\)/) // the global rule stays: the plain links of the pages need it
  })

  it('keeps !important to the height and position of the mask, the width of the phone Dialog and Drawer, and nothing else', () => {
    const lines = prime.split('\n').filter((line) => line.includes('!important'))
    expect(lines.length).toBeGreaterThan(0)
    for (const line of lines) expect(line, line).toMatch(/\.p-(dialog-mask|drawer-mask|dialog|drawer-right)/)
    const phone = prime.slice(prime.indexOf('@media (max-width:767px){\n    .p-dialog-mask'))
    expect(phone).toContain('.p-dialog-mask,.p-drawer-mask{top:var(--vvt,0)!important;height:var(--vvh,100dvh)!important}')
    expect(phone).toContain('.p-dialog-mask{align-items:flex-end!important}')
  })

  it('has the sheet rules (itk-sheet, the action sheet) and the toast rules, all inside the itk-admin layer', () => {
    for (const part of ['.p-drawer.itk-sheet{', '.itk-action-sheet .p-menu-item-link{min-height:48px}', '.p-toast.p-toast-bottom-center{left:12px;right:12px', '.p-menu-item.itk-danger']) expect(prime, part).toContain(part)
    expect(prime.trim().startsWith('@layer itk-admin{')).toBe(true)
    expect(prime.trim().endsWith('}')).toBe(true)
  })
})

// D1 of the browser acceptance: a PrimeVue Button drawn as <a> kept the link color of base.css (the label took the color of the button ground).
describe('prime.css: a Button drawn as a link', () => {
  const base = readFileSync('src/styles/base.css', 'utf8')
  const layers = readFileSync('src/styles/layers.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

  it('gives the color and the underline back to the layer of PrimeVue for every state, in the itk-admin layer', () => {
    const rule = prime.match(/a\.p-button,a\.p-button:hover,a\.p-button:visited,a\.p-button:focus-visible\{([^}]*)\}/)
    expect(rule).not.toBeNull()
    expect(rule[1]).toContain('color:revert-layer')
    expect(rule[1]).not.toContain('text-decoration') // revert-layer would bring back the browser underline (D1 side effect)
  })

  it('draws no underline on a button drawn as a link, except the link variant', () => {
    const rule = prime.match(/a\.p-button:not\(\.p-button-link\)\{([^}]*)\}/)
    expect(rule).not.toBeNull()
    expect(rule[1]).toContain('text-decoration:none')
  })

  it('is effective: the global link rules and this one are in itk-admin, which comes after primevue, and a.p-button is more specific than a:hover', () => {
    expect(layers).toMatch(/@layer itk-reset, primevue, itk-admin/)
    expect(base).toMatch(/\na\{color:/)
    expect(base).toMatch(/\na:hover\{color:/)
  })

  it('every <a> button of the views is a Button of PrimeVue (as="a"), so the rule reaches it; the Call button of a request is one', () => {
    const source = readFileSync('src/components/requests/RequestDetails.vue', 'utf8')
    expect(source).toMatch(/<Button v-if="tel" as="a" class="rd-call" :href="'tel:' \+ tel"/)
  })
})

// D9 of the browser acceptance: the focusable combobox of a Select (its label) is as high as the field, 44 px on a phone: it sat inside the 1 px border and measured 42.
describe('prime.css: the combobox of a Select is as high as the field', () => {
  it('sets the line-height of the Select label to the field height and takes the two borders back with the margin', () => {
    expect(prime).toMatch(/\.p-select-label\{margin-block:-1px;line-height:var\(--itk-field-h\)\}/)
  })

  it('the field height is 44 px on a phone and a touch tablet and 36 px with a mouse, and the root of the Select takes the same min-height', () => {
    expect(tokens).toMatch(/--itk-field-h:44px/)
    expect(tokens).toMatch(/--itk-field-h:36px/)
    expect(prime).toMatch(/\.p-select,[^{]*\{min-height:var\(--itk-field-h\)/)
  })
})
