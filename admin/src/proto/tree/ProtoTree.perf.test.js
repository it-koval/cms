// @vitest-environment jsdom
// P3 item 9: 500 nodes. jsdom is many times slower than a browser, so these numbers are an upper bound and a comparison with the old SortableTree on the same data;
// the page #/__proto/tree shows the same measurement in a real browser.
import { afterEach, describe, expect, it } from 'vitest'
import { h } from 'vue'
import SortableTree from '@/components/ui/SortableTree.vue'
import { flushPromises } from '../flush.js'
import { mountProto } from '../testing.js'
import { bigTree } from './data.js'
import { fire, grip, harness, order } from './testkit.js'

let mounted
afterEach(async () => {
  await new Promise((resolve) => setTimeout(resolve, 5))
  mounted?.unmount()
  mounted = null
})
const timed = async (fn) => { const t0 = performance.now(); await fn(); await flushPromises(); return performance.now() - t0 }
const log = (...a) => console.log('P3 item 9 (jsdom, 500 nodes):', ...a)

async function draw(props) {
  const api = {}
  mounted = await mountProto(harness({ nodes: [], props: { label: (n) => n.title, ...props }, api }))
  await flushPromises()
  const ms = await timed(() => { api.nodes.value = bigTree(500, 25) })
  expect(order(mounted.el)).toHaveLength(500)
  return { api, root: mounted.el, ms }
}

describe('9. 500 nodes', () => {
  it('Tree draws 500 rows and redraws after an Alt+Down move', async () => {
    const { api, root, ms } = await draw({ tools: true })
    const key = await timed(async () => { fire(grip(root, '3'), 'keydown', { key: 'ArrowDown', code: 'ArrowDown', altKey: true }) })
    expect(api.moves).toHaveLength(1)
    expect(order(root)).toHaveLength(500)
    log(`Tree: draw ${ms.toFixed(0)} ms, Alt+Down ${key.toFixed(0)} ms`)
    expect(ms).toBeLessThan(60000)
  }, 180000)

  it('the old SortableTree on the same data (baseline)', async () => {
    const nodes = bigTree(500, 25)
    const t0 = performance.now()
    mounted = await mountProto({ render: () => h(SortableTree, { nodes, tools: true }) })
    await flushPromises()
    const ms = performance.now() - t0
    expect(mounted.el.querySelectorAll('.st-item')).toHaveLength(500)
    log(`old SortableTree: draw ${ms.toFixed(0)} ms`)
  }, 120000)
})
