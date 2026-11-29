import { afterEach, describe, expect, it } from 'vitest'
import { initI18n } from '@/i18n/index.js'
import { recordChanges } from './changes.js'

describe('recordChanges of a matrix record', () => {
  afterEach(async () => { await initI18n('ru') })

  const rec = { cols: [{ id: 'a' }, { id: 'b' }], rows: [{ _id: '1', vals: [] }] }
  const pub = { cols: [{ id: 'a' }], rows: [{ _id: '1', vals: [] }] }

  it('names the changed parts as the collection does, not "Тарифы"', () => {
    const cfg = { view: 'matrix', matrix: { words: { colsTitle: 'Тарифы', rowsTitle: 'Опции' } }, tabs: [] }
    const out = recordChanges(cfg, rec, pub)
    expect(out).toHaveLength(1)
    expect(out[0].field.label).toBe('Тарифы')
    expect(out[0]).toMatchObject({ val: '2 колонок', old: '1 колонок' })
  })

  it('counts in the form of the language: one column, two columns', async () => {
    await initI18n('en')
    const out = recordChanges({ view: 'matrix', matrix: {}, tabs: [] }, rec, pub)
    expect(out[0]).toMatchObject({ val: '2 columns', old: '1 column' })
  })

  it('a collection may name the unit itself', () => {
    const out = recordChanges({ view: 'matrix', matrix: { words: { colsUnit: 'тарифа' } }, tabs: [] }, rec, pub)
    expect(out[0]).toMatchObject({ val: '2 тарифа', old: '1 тарифа' })
  })

  it('has general titles without matrix.words', () => {
    const out = recordChanges({ view: 'matrix', matrix: {}, tabs: [] }, rec, pub)
    expect(out[0].field.label).toBe('Столбцы')
    const rows = recordChanges({ view: 'matrix', matrix: {}, tabs: [] }, { cols: pub.cols, rows: [] }, pub)
    expect(rows[0].field.label).toBe('Строки')
  })

  it('nothing changed, nothing reported', () => {
    expect(recordChanges({ view: 'matrix', matrix: {}, tabs: [] }, pub, pub)).toEqual([])
  })
})

describe('page text metadata changes', () => {
  it('equates empty, null and missing values, and detects an image change', async () => {
    const { loadSchema } = await import('@/schema/registry.js')
    const { pageChanges } = await import('./changes.js')
    loadSchema({ pageFields: [
      { k: 'title', t: 'text', label: 'Title' },
      { k: 'seo.title', t: 'text', label: 'Search title' },
      { k: 'seo.description', t: 'textarea', label: 'Description' },
      { k: 'seo.ogImage', t: 'text', label: 'Social image' },
    ] })
    const empty = { title: '', seo: { title: '', description: '', ogImage: '' }, sections: [] }
    const missing = { seo: { title: null, description: null }, sections: [] }
    expect(pageChanges(empty, missing)).toEqual([])
    expect(pageChanges(missing, empty)).toEqual([])
    expect(pageChanges({ ...empty, seo: { ...empty.seo, ogImage: '/social.jpg' } }, missing)).toEqual([
      expect.objectContaining({ kind: 'meta', key: 'seo.ogImage', val: '/social.jpg' }),
    ])
  })

  it('reports a new or removed social image as a change in either direction', async () => {
    const { loadSchema } = await import('@/schema/registry.js')
    const { pageChanges } = await import('./changes.js')
    loadSchema({ pageFields: [{ k: 'seo.ogImage', t: 'text', label: 'Social image' }] })
    const base = { seo: {}, sections: [] }
    const withImage = { ...base, seo: { ogImage: '/uploads/a.jpg' } }
    expect(pageChanges(withImage, base).map((c) => c.key)).toEqual(['seo.ogImage'])
    expect(pageChanges(base, withImage).map((c) => c.key)).toEqual(['seo.ogImage'])
  })

})
