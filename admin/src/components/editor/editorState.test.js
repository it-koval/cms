import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { saveDraft, publish, getDraft, createTranslation, removeTranslation } = vi.hoisted(() => ({ saveDraft: vi.fn(), publish: vi.fn(), getDraft: vi.fn(), createTranslation: vi.fn(), removeTranslation: vi.fn() }))

vi.mock('@/api/index.js', async () => {
  const http = await vi.importActual('@/api/http.js')
  return {
    api: {
      pages: {
        getDraft, publish, createTranslation, removeTranslation, list: async () => [], submit: vi.fn(), returnToAuthor: vi.fn(), revert: vi.fn(),
        saveDraft: (id, locale, data, baseVersion) => saveDraft(id, locale, data, baseVersion),
      },
    },
    isConflict: http.isConflict,
    whileClosing: http.whileClosing,
  }
})
vi.mock('@/stores/app.js', () => ({ app: { locale: 'ru', languages: { main: 'ru', list: [{ code: 'ru', name: 'Русский' }] }, user: null }, can: () => true }))

import { ApiError, http } from '@/api/http.js'
import { useEditorState } from './editorState.js'

const draft = () => ({ id: 'p1', title: 'Страница', template: '', version: 'v1', sections: [{ id: 's1', type: 'text', hidden: false, data: { body: 'a' } }], fields: {} })

async function openEditor() {
  getDraft.mockResolvedValue({ translated: true, locales: {}, shell: { id: 'p1', template: '' }, page: draft(), published: null })
  const ed = useEditorState('p1', 'ru')
  await ed.load()
  return ed
}

beforeEach(() => {
  vi.stubGlobal('window', { addEventListener() {}, removeEventListener() {}, location: {} })
  vi.stubGlobal('innerWidth', 1400)
  saveDraft.mockReset().mockResolvedValue({ version: 'v2', updatedAt: 'now' })
  publish.mockReset().mockResolvedValue({})
})
afterEach(() => { vi.unstubAllGlobals() })

describe('page editor: a failed save is not a saved one', () => {
  it('does not retry a rejected autosave after the user discards it and leaves', async () => {
    const ed = await openEditor()
    saveDraft.mockRejectedValueOnce(new ApiError('Сервер недоступен', 503))
    ed.updateData('s1', { body: 'discarded' })
    await expect(ed.flushAll()).rejects.toMatchObject({ code: 'save_failed' })
    ed.discardPending()
    ed.dispose()
    await ed.flush()
    expect(saveDraft).toHaveBeenCalledTimes(1)
  })
  it('flush resolves false while the save fails and true once it goes through', async () => {
    const ed = await openEditor()
    saveDraft.mockRejectedValueOnce(new ApiError('Сервер недоступен', 503))
    ed.updateData('s1', { body: 'b' })
    expect(await ed.flush()).toBe(false)
    expect(ed.save).toBe('error')
    expect(await ed.flush()).toBe(true) // the failed edit waited and is sent again
    expect(saveDraft).toHaveBeenCalledTimes(2)
    expect(ed.save).toBe('saved')
  })

  it('flush resolves true when there is nothing to save', async () => {
    const ed = await openEditor()
    expect(await ed.flush()).toBe(true)
    expect(saveDraft).not.toHaveBeenCalled()
  })

  it('flushAll rejects with the reason and the code of a failed save', async () => {
    const ed = await openEditor()
    saveDraft.mockRejectedValue(new ApiError('Нет связи', 0))
    ed.updateData('s1', { body: 'b' })
    const err = await ed.flushAll().catch((e) => e)
    expect(err.code).toBe('save_failed')
    expect(err.message).toContain('Нет связи')
  })

  it('a conflict still stops flushAll with its own message, not as a failed save', async () => {
    const ed = await openEditor()
    saveDraft.mockRejectedValue(new ApiError('Изменили', 409, { code: 'conflict', current: { version: 'v9' } }))
    ed.updateData('s1', { body: 'b' })
    const err = await ed.flushAll().catch((e) => e)
    expect(err).toBeInstanceOf(Error)
    expect(err.code).toBeUndefined()
    expect(await ed.flush()).toBe(false)
  })

  it('publish does not reach the API when the last edit failed to save', async () => {
    const ed = await openEditor()
    saveDraft.mockRejectedValue(new ApiError('Ошибка сервера', 500))
    ed.updateData('s1', { body: 'b' })
    const r = await ed.publish()
    expect(r.ok).toBe(false)
    expect(publish).not.toHaveBeenCalled()
  })

  it('publish goes on once the save goes through', async () => {
    const ed = await openEditor()
    ed.updateData('s1', { body: 'b' })
    getDraft.mockResolvedValue({ translated: true, locales: {}, shell: {}, page: { ...draft(), version: 'v2', status: 'published' }, published: draft() })
    expect((await ed.publish()).ok).toBe(true)
    expect(publish).toHaveBeenCalledWith('p1', 'ru', 'v2')
  })

  it('shows a conflict before publishing a stale reviewed version even when no local edit is pending', async () => {
    const ed = await openEditor()
    publish.mockRejectedValueOnce(new ApiError('Changed', 409, { code: 'conflict', current: { version: 'v5' } }))
    expect((await ed.publish()).ok).toBe(false)
    expect(publish).toHaveBeenCalledWith('p1', 'ru', 'v1')
    expect(ed.conflict.version).toBe('v5')
    expect(saveDraft).not.toHaveBeenCalled()
    await ed.keepMine()
    expect(saveDraft.mock.calls[0][3]).toBe('v5')
  })
})

describe('page editor: an edit typed while the publish is on its way', () => {
  it('stays on screen and is saved by the next autosave', async () => {
    const ed = await openEditor()
    ed.updateData('s1', { body: 'b' })
    publish.mockImplementation(async () => { ed.updateData('s1', { body: 'typed during publish' }); return {} })
    getDraft.mockResolvedValue({ translated: true, locales: {}, shell: {}, page: { ...draft(), version: 'v2', status: 'published' }, published: draft() })
    expect((await ed.publish()).ok).toBe(true)
    expect(ed.page.sections[0].data.body).toBe('typed during publish')
    expect(ed.save).toBe('busy')
    expect(await ed.flush()).toBe(true)
    expect(saveDraft.mock.calls.at(-1)[2].sections[0].data.body).toBe('typed during publish')
  })
})

describe('page editor: the bar after a publish', () => {
  it('keeps the error of an edit typed during the publish that failed to save', async () => {
    const ed = await openEditor()
    saveDraft.mockRejectedValue(new ApiError('Нет связи', 0))
    publish.mockImplementation(async () => { ed.updateData('s1', { body: 'typed' }); await ed.flush(); return {} })
    getDraft.mockResolvedValue({ translated: true, locales: {}, shell: {}, page: { ...draft(), status: 'published' }, published: draft() })
    expect((await ed.publish()).ok).toBe(true)
    expect(ed.save).toBe('error')
  })
})

describe('page editor: keepalive only for a closing tab and only when the body fits', () => {
  let fetchMock
  beforeEach(() => {
    fetchMock = vi.fn(async () => new Response(JSON.stringify({ version: 'v2', updatedAt: 'now' }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    saveDraft.mockImplementation((id, locale, data, baseVersion) => http.put(`pages/${id}/draft`, { ...data, baseVersion }, { locale }))
  })
  const bigText = (n) => 'я'.repeat(n)

  it('an ordinary autosave of a long Russian text is not keepalive', async () => {
    const ed = await openEditor()
    ed.updateData('s1', { body: bigText(33000) }) // 33000 characters, 66000 bytes: over the limit for keepalive
    expect(await ed.flush()).toBe(true)
    expect(fetchMock.mock.calls[0][1].keepalive).toBe(false)
  })

  it('an ordinary small autosave is not keepalive either', async () => {
    const ed = await openEditor()
    ed.updateData('s1', { body: 'коротко' })
    await ed.flush()
    expect(fetchMock.mock.calls[0][1].keepalive).toBe(false)
  })

  it('the save of a closing tab is keepalive when the body is small', async () => {
    const ed = await openEditor()
    ed.updateData('s1', { body: 'коротко' })
    ed.saveNow({ preventDefault() {} })
    expect(fetchMock.mock.calls[0][1].keepalive).toBe(true)
  })

  it('the save of a closing tab is not keepalive when the body is over the limit in bytes', async () => {
    const ed = await openEditor()
    ed.updateData('s1', { body: bigText(31000) }) // under 60000 characters, over 60000 bytes
    ed.saveNow({ preventDefault() {} })
    expect(fetchMock.mock.calls[0][1].keepalive).toBe(false)
  })

  it('asks before closing with a save in flight and checks the next edit against its answer', async () => {
    let finish
    fetchMock.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve }))
    const ed = await openEditor()
    ed.updateData('s1', { body: 'first edit' })
    const pending = ed.flush()
    ed.updateData('s1', { body: 'second edit' })
    const event = { preventDefault: vi.fn() }
    ed.saveNow(event)
    expect(event.preventDefault).toHaveBeenCalledOnce()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    finish(new Response(JSON.stringify({ version: 'v2' })))
    expect(await pending).toBe(true)
    expect(saveDraft.mock.calls.map(([, , data, version]) => [data.sections[0].data.body, version]))
      .toEqual([['first edit', 'v1'], ['second edit', 'v2']])
  })

  it('includes a checked keepalive save in the queue if the user stays and publishes', async () => {
    let finish
    fetchMock.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve }))
    const ed = await openEditor()
    ed.updateData('s1', { body: 'reviewed' })
    ed.saveNow({ preventDefault() {} })
    const publishing = ed.publish()
    expect(publish).not.toHaveBeenCalled()
    finish(new Response(JSON.stringify({ version: 'v2' })))
    expect((await publishing).ok).toBe(true)
    expect(publish).toHaveBeenCalledWith('p1', 'ru', 'v2')
  })

  it('a closing tab with nothing to save and nothing on its way sends nothing', async () => {
    const ed = await openEditor()
    ed.saveNow({ preventDefault() {} })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('a closing tab whose last save failed makes the browser ask', async () => {
    const ed = await openEditor()
    saveDraft.mockRejectedValueOnce(new ApiError('Нет связи', 0))
    ed.updateData('s1', { body: 'b' })
    await ed.flush()
    const e = { preventDefault: vi.fn() }
    ed.saveNow(e)
    expect(e.preventDefault).toHaveBeenCalled()
  })
})

describe('page language drafts and asynchronous loads', () => {
  it('creates a copied or blank translation under the requested language', async () => {
    for (const from of ['ru', null]) {
      getDraft.mockResolvedValueOnce({ translated: false, locales: { ru: { title: 'Оригинал' } }, shell: { id: 'p1' }, page: null, published: null })
      const ed = useEditorState('p1', 'kk')
      await ed.load()
      expect(ed.translated).toBe(false)
      createTranslation.mockResolvedValueOnce({})
      getDraft.mockResolvedValueOnce({ translated: true, locales: {}, shell: { id: 'p1' }, page: draft(), published: null })
      expect(await ed.createVersion(from)).toBe(true)
      expect(createTranslation).toHaveBeenLastCalledWith('p1', 'kk', { from })
      expect(ed.status).toBe('draft')
      ed.dispose()
    }
  })

  it('keeps edited content and the pending save after translation deletion fails', async () => {
    const ed = await openEditor()
    ed.updateData('s1', { body: 'Мои правки' })
    removeTranslation.mockRejectedValueOnce(new Error('offline'))
    expect(await ed.removeVersion()).toBe(false)
    expect(ed.page.sections[0].data.body).toBe('Мои правки')
    expect(await ed.flush()).toBe(true)
    expect(saveDraft).toHaveBeenCalledWith('p1', 'ru', expect.objectContaining({ sections: [expect.objectContaining({ data: { body: 'Мои правки' } })] }), 'v1')
    ed.dispose()
  })

  it('keeps a newer load when an older language draft response arrives later', async () => {
    const ed = await openEditor()
    let finish
    getDraft.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve }))
    const old = ed.load()
    getDraft.mockResolvedValueOnce({ translated: true, locales: {}, shell: { id: 'p1' }, page: { ...draft(), title: 'Новая' }, published: null })
    await ed.load()
    finish({ translated: true, locales: {}, shell: { id: 'p1' }, page: { ...draft(), title: 'Старая' }, published: null })
    await old
    expect(ed.page.title).toBe('Новая')
    ed.dispose()
  })

  it('does not apply an outstanding history reload after the editor is disposed', async () => {
    const ed = await openEditor()
    let finish
    getDraft.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve }))
    const restore = ed.reloadDraft()
    ed.dispose()
    finish({ page: { ...draft(), title: 'Из истории' }, published: null })
    await restore
    expect(ed.page.title).toBe('Страница')
  })

  it('locks the editor during a history draft reload and saves subsequent edits with the restored version', async () => {
    const ed = await openEditor()
    let finish
    getDraft.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve }))
    const reload = ed.reloadDraft()
    expect(ed.busy).toBe(true)
    ed.updateData('s1', { body: 'blocked while reloading' })
    expect(ed.page.sections[0].data.body).toBe('a')
    finish({ page: { ...draft(), version: 'v9' }, published: null })
    await reload
    expect(ed.busy).toBe(false)
    ed.updateData('s1', { body: 'new edit' })
    expect(await ed.flush()).toBe(true)
    expect(saveDraft.mock.lastCall[3]).toBe('v9')
  })
})

describe('page SEO patches and section autosave', () => {
  async function openPublished() {
    const { loadSchema } = await import('@/schema/registry.js')
    loadSchema({ pageFields: [
      { k: 'title', t: 'text', label: 'Title', max: 70 },
      { k: 'seo.title', t: 'text', label: 'Search title', max: 70 },
      { k: 'seo.description', t: 'textarea', label: 'Description', max: 160 },
      { k: 'seo.ogImage', t: 'text', label: 'Social image' },
    ] })
    const page = { ...draft(), url: '/about', seo: { title: 'Search title', description: 'Description', canonical: '/canonical', robots: 'index,follow' } }
    getDraft.mockResolvedValue({ translated: true, locales: {}, shell: { id: 'p1', template: '' }, page: structuredClone(page), published: structuredClone(page) })
    const ed = useEditorState('p1', 'ru')
    await ed.load()
    return ed
  }

  it('sends only the changed image and uses the complete returned SEO map for page state and publication changes', async () => {
    const ed = await openPublished()
    try {
      const seo = { ...ed.page.seo, ogImage: '/social.jpg', title: 'Hook title' }
      saveDraft.mockResolvedValue({ ...ed.page, seo, version: 'v2', updatedAt: 'now' })
      await ed.saveMeta({ title: ed.page.title, url: ed.page.url, parentId: null, template: '', seo: { ogImage: '/social.jpg' } })
      expect(saveDraft.mock.calls[0][2].seo).toEqual({ ogImage: '/social.jpg' })
      expect(ed.page.seo).toEqual(seo)
      expect(ed.changes).toContainEqual(expect.objectContaining({ key: 'seo.ogImage' }))
      expect(ed.status).toBe('changed')
    } finally { ed.discardPending(); ed.dispose() }
  })

  it('omits SEO when settings contain no changed SEO keys', async () => {
    const ed = await openPublished()
    try {
      saveDraft.mockResolvedValue({ ...ed.page, title: 'New title', version: 'v2' })
      await ed.saveMeta({ title: 'New title', url: ed.page.url, parentId: null, template: '', seo: {} })
      expect(saveDraft.mock.calls[0][2]).not.toHaveProperty('seo')
    } finally { ed.discardPending(); ed.dispose() }
  })

  it('saves a section successfully without sending seo and keeps the current SEO map', async () => {
    const ed = await openPublished()
    try {
      const seo = { ...ed.page.seo }
      ed.updateData('s1', { body: 'section autosave' })
      expect(await ed.flush()).toBe(true)
      expect(saveDraft).toHaveBeenCalledTimes(1)
      expect(saveDraft.mock.calls[0][2]).not.toHaveProperty('seo')
      expect(saveDraft.mock.calls[0][2].sections[0].data.body).toBe('section autosave')
      expect(ed.page.seo).toEqual(seo)
      expect(ed.save).toBe('saved')
    } finally { ed.discardPending(); ed.dispose() }
  })

  it('does not send stale SEO during section autosave or Keep mine after a conflict', async () => {
    const ed = await openPublished()
    try {
      saveDraft.mockRejectedValueOnce(new ApiError('Changed', 409, { code: 'conflict', current: { version: 'v9' } }))
      ed.updateData('s1', { body: 'section edit' })
      expect(await ed.flush()).toBe(false)
      expect(saveDraft.mock.calls[0][2]).not.toHaveProperty('seo')
      const serverSeo = { ...ed.page.seo, ogImage: '/server-social.jpg' }
      saveDraft.mockResolvedValueOnce({ ...ed.page, seo: serverSeo, version: 'v10', updatedAt: 'now' })
      await ed.keepMine()
      expect(saveDraft).toHaveBeenCalledTimes(2)
      expect(saveDraft.mock.calls[1][2]).not.toHaveProperty('seo')
      expect(saveDraft.mock.calls[1][3]).toBe('v9')
      expect(ed.page.seo).toEqual(serverSeo)
      expect(ed.changes).toContainEqual(expect.objectContaining({ key: 'seo.ogImage' }))
    } finally { ed.discardPending(); ed.dispose() }
  })
})
