// @vitest-environment jsdom
// SPEC 13.2: Icon draws a PrimeIcons glyph by the table of icons.js, our own SVG for the names PrimeIcons has no analog for.
import { readFileSync } from 'node:fs'
import { createApp, h, nextTick, ssrContextKey } from 'vue'
import { describe, expect, it } from 'vitest'
import Icon from './Icon.vue'
import source from './Icon.vue?raw'
import { ICONS } from './icons.js'
import { clientComponent } from '@/test/clientComponent.js'

clientComponent(Icon, source)

const css = readFileSync('node_modules/primeicons/primeicons.css', 'utf8')
const classes = new Set([...css.matchAll(/^\.(pi-[a-z0-9-]+)(?::before)?\s*[{,]/gm)].map((m) => m[1]))

async function draw(props) {
  const host = document.createElement('div')
  document.body.append(host)
  const app = createApp({ render: () => h(Icon, props) })
  app.provide(ssrContextKey, { modules: new Set() })
  app.mount(host)
  await nextTick()
  const html = host.innerHTML
  const el = host.firstElementChild
  app.unmount()
  host.remove()
  return { html, el }
}

describe('the table of icons.js', () => {
  it('has 82 names; every class exists in PrimeIcons 7.0.0, every other name has a path', () => {
    expect(JSON.parse(readFileSync('node_modules/primeicons/package.json', 'utf8')).version).toBe('7.0.0')
    expect(Object.keys(ICONS)).toHaveLength(82)
    for (const [name, icon] of Object.entries(ICONS)) {
      if (icon.pi) expect(classes.has(icon.pi), `${name}: ${icon.pi}`).toBe(true)
      else expect(icon.svg, name).toMatch(/^M/)
      expect(Boolean(icon.pi) !== Boolean(icon.svg), name).toBe(true)
    }
  })

  it('the names without an analog stay SVG (exception I2prime): 10, and `grip` is the drag handle pi-bars (13.3 I15)', () => {
    expect(Object.entries(ICONS).filter(([, icon]) => icon.svg).map(([name]) => name).sort()).toEqual(['bold', 'crop', 'enter', 'italic', 'layers', 'listOl', 'panelL', 'redo', 'rows', 'unlink'])
    expect(ICONS.grip).toEqual({ pi: 'pi-bars' })
  })

  it('names that were duplicates of our own icons share a class', () => {
    expect([ICONS.menu.pi, ICONS.more2.pi]).toEqual(['pi-bars', 'pi-bars'])
    expect([ICONS.pages.pi, ICONS.doc.pi]).toEqual(['pi-file', 'pi-file'])
    expect([ICONS.external.pi, ICONS.external2.pi]).toEqual(['pi-external-link', 'pi-external-link'])
  })
})

describe('Icon.vue', () => {
  it('draws <i class="pi pi-…" aria-hidden="true"> for a name with an analog; the class ic stays for the screens that address it', async () => {
    const { el } = await draw({ name: 'plus' })
    expect(el.tagName).toBe('I')
    expect(el.classList.contains('pi')).toBe(true)
    expect(el.classList.contains('pi-plus')).toBe(true)
    expect(el.classList.contains('ic')).toBe(true)
    expect(el.getAttribute('aria-hidden')).toBe('true')
  })

  it('draws the old SVG for a name without an analog', async () => {
    const { el } = await draw({ name: 'bold' })
    expect(el.tagName.toLowerCase()).toBe('svg')
    expect(el.getAttribute('aria-hidden')).toBe('true')
    expect(el.querySelector('path').getAttribute('d')).toBe(ICONS.bold.svg)
  })

  it('size is a class of the box: s14, s16, s20', async () => {
    for (const size of ['s14', 's16', 's20']) {
      expect((await draw({ name: 'check', size })).el.classList.contains(size)).toBe(true)
    }
    expect((await draw({ name: 'bold', size: 's20' })).el.classList.contains('s20')).toBe(true)
  })

  it('an unknown name falls back to the document icon', async () => {
    const { el } = await draw({ name: 'no-such-icon' })
    expect(el.classList.contains(ICONS.doc.pi)).toBe(true)
  })
})
