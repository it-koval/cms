// Review of stage E1 (SPEC 3.1): checkbox, radio and switch get a 44x44 px tap area on the finger sizes only; the condition is the one of tokens.css.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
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

  it('keeps !important to the height and position of the mask, the width of the phone Dialog and Drawer, and the inline position of the Toast, and nothing else', () => {
    const lines = prime.split('\n').filter((line) => line.includes('!important'))
    expect(lines.length).toBeGreaterThan(0)
    for (const line of lines) expect(line, line).toMatch(/\.p-(dialog-mask|drawer-mask|dialog|drawer-right|toast)/)
    const phone = prime.slice(prime.indexOf('@media (max-width:767px){\n    .p-dialog-mask'))
    expect(phone).toContain('.p-dialog-mask,.p-drawer-mask{top:var(--vvt,0)!important;height:var(--vvh,100dvh)!important}')
    expect(phone).toContain('.p-dialog-mask{align-items:flex-end!important}')
  })

  it('has the sheet rules (itk-sheet, the action sheet) and the toast rules, all inside the itk-admin layer', () => {
    for (const part of ['.p-drawer.itk-sheet{', '.itk-action-sheet .p-menu-item-link{min-height:48px}', '.p-toast.p-toast-bottom-center{left:12px!important;right:12px!important', '.p-menu-item.itk-danger']) expect(prime, part).toContain(part)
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

// P1-1 of the acceptance on a real server: the hidden input of the tick of a media tile sat 32 px up and left of the visible box, so only a quarter of the box answered a finger.
// The cause was an own `inset/top/left` of the tile that beat the centered rule of prime.css (a scoped rule is outside the layers, so it always wins).
describe('the tap area of checkbox, radio and switch is centered on the box', () => {
  const head = '@media (max-width:1199px) and (not ((min-width:768px) and (pointer:fine))){'
  const start = prime.indexOf(head)
  const block = prime.slice(start + head.length, prime.indexOf('\n  }', start))
  const rule = block.match(/\.p-checkbox-input,\.p-radiobutton-input,\.p-toggleswitch-input\{([^}]*)\}/)[1]
  const decl = Object.fromEntries(rule.split(';').filter(Boolean).map((d) => d.split(/:(.*)/s).slice(0, 2)))

  it('puts the corner of the input at 50% of the box and pulls it back by half of its own size: the centers meet for a box of any size', () => {
    expect(decl.top).toBe('50%')
    expect(decl.left).toBe('50%')
    expect(decl['inset-block-start']).toBe('50%') // the logical sides of the theme (inset-block-start, inset-inline-start) say the same
    expect(decl['inset-inline-start']).toBe('50%')
    expect(decl.transform).toBe('translate(-50%,-50%)')
    for (const box of [18, 20, 24, 40]) { // the centre of the input = 50% of the box - 50% of 44 + 22 = 50% of the box
      const centre = box * 0.5 - 0.5 * parseFloat(decl.width) + parseFloat(decl.width) / 2
      expect(centre).toBe(box / 2)
    }
  })

  it('has no own position of that input in any component: a scoped top, left or inset would shift it again', () => {
    const files = []
    const walk = (dir) => { for (const name of readdirSync(dir)) { const f = join(dir, name); statSync(f).isDirectory() ? walk(f) : f.endsWith('.vue') && files.push(f) } }
    walk('src')
    const bad = []
    for (const f of files) {
      for (const [, css] of readFileSync(f, 'utf8').matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)) {
        for (const [, sel, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
          if (/((checkbox|radiobutton|toggleswitch)-input|mpick-in)/.test(sel) && /(^|;|\s)(top|left|right|bottom|inset[a-z-]*|transform|width|height)\s*:/.test(body)) bad.push(`${f}: ${sel.trim()}`)
        }
      }
    }
    expect(bad).toEqual([])
  })
})

// P2-2: the 44 px rule of the fields never reaches the slider, and the touch target of its handle is an ::after (the ::before of PrimeVue is the visible dot).
describe('the slider on a phone', () => {
  it('is not a field: no height or min-height on .p-slider, no rule on the ::before of its handle', () => {
    expect(prime).not.toMatch(/\.p-slider(\s|,|\{|\.)[^{]*\{[^}]*(min-)?height/)
    expect(prime).not.toMatch(/p-slider-handle::before/)
    expect(prime).toContain('.th-range .p-slider-handle::after{content:\'\';position:absolute;inset:-12px;border-radius:50%}')
    expect(prime).not.toMatch(/\.p-slider[^{]*\{[^}]*background/)
  })
})

// P2-3: the colour swatch and the jump plates of the settings reach 44 px where the finger sizes hold, and only there.
describe('the targets of a finger', () => {
  const head = '@media (max-width:1199px) and (not ((min-width:768px) and (pointer:fine))){'
  const start = prime.indexOf(head)
  const block = prime.slice(start, prime.indexOf('\n  }', start))
  it('has the colour swatch in the finger block and the jump plates 44 px after their own 30 px rule', () => {
    expect(block).toContain('.p-colorpicker-preview{min-width:44px;min-height:44px}')
    expect(prime).toMatch(/\.set-jump \.sj-b\{min-height:30px;gap:6px\}\n\s*@media \(max-width:1199px\) and \(not \(\(min-width:768px\) and \(pointer:fine\)\)\)\{\.set-jump \.sj-b\{min-height:44px\}\}/) // after the rule it overrides
  })
})

describe('the toast on a phone', () => {
  it('fills the width, and stands over the footer of an open dialog', () => {
    expect(prime).toContain('.p-toast.p-toast-bottom-center{left:12px!important;right:12px!important;width:auto;transform:none!important}')
    expect(prime).toMatch(/body:has\(\.p-dialog-mask,\.p-drawer-mask\) \.p-toast\.p-toast-bottom-center\{bottom:calc\(88px/)
  })
})
