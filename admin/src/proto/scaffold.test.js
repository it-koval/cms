// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { flushPromises } from './flush.js'
import { groups, groupKeys } from './groups.js'
import { mountProto } from './testing.js'

let mounted
afterEach(() => { mounted?.unmount(); mounted = null })

describe('prototype scaffold', () => {
  it('registers the six groups', () => {
    expect(groupKeys).toEqual(['theme', 'overlays', 'tree', 'fields', 'table', 'sortable'])
  })

  it.each(groupKeys)('page of group %s mounts inside PrimeVue Config', async (key) => {
    const { default: Page } = await groups[key].load()
    mounted = await mountProto(Page)
    await flushPromises()
    expect(mounted.el.children.length).toBeGreaterThan(0)
    expect(mounted.app.config.globalProperties.$primevue).toBeTruthy()
  })
})
