// The phone and touch-tablet rules of the older global stylesheets must not undo the 44 px tap areas of PrimeVue controls (stand acceptance, P1-1, P2-2).
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const styles = readdirSync('src/styles').filter((f) => f.endsWith('.css')).map((f) => join('src/styles', f))
const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '')
const rules = styles.flatMap((file) => [...strip(readFileSync(file, 'utf8')).matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ file, selector: m[1].trim(), body: m[2] })))

describe('global stylesheets leave the tap areas of PrimeVue controls alone', () => {
  it('no element rule sizes the hidden input of Checkbox, RadioButton or ToggleSwitch', () => {
    const sizing = rules.filter((r) => /(^|,)\s*input\[type=(checkbox|radio)\]/.test(r.selector) && /(^|;)\s*(width|height)\s*:/.test(r.body))
    expect(sizing.length).toBeGreaterThan(0)
    for (const r of sizing) {
      for (const part of r.selector.split(',').filter((s) => /input\[type=(checkbox|radio)\]/.test(s))) {
        const kind = /checkbox/.test(part) ? ['p-checkbox-input', 'p-toggleswitch-input'] : ['p-radiobutton-input']
        for (const cls of kind) expect(part, `${r.file}: ${part} must exclude .${cls}`).toContain(`:not(.${cls})`)
      }
    }
  })

  it('no rule sets the height of the theme radius slider root (#th-radius is a Slider, its track keeps PrimeVue size)', () => {
    const offenders = rules.filter((r) => /#th-radius(?![-\w])/.test(r.selector) && /(^|;)\s*height\s*:/.test(r.body))
    expect(offenders.map((r) => `${r.file}: ${r.selector}`)).toEqual([])
  })
})
