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
