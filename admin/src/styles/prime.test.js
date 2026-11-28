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
