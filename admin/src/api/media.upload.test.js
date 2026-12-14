// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { upload } from './media.js'
import { ApiError } from './http.js'
import { t } from '@/i18n/index.js'

beforeEach(() => {
  window.ITK_ADMIN = { upload: { maxBytes: 1024 } }
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: 'x' }), { status: 201 })))
})
afterEach(() => { delete window.ITK_ADMIN; vi.unstubAllGlobals() })

describe('the upload size limit', () => {
  it('rejects a larger file with a readable 413 before sending it', async () => {
    const result = upload(new File([new Uint8Array(2048)], 'a.jpg'))
    await expect(result).rejects.toBeInstanceOf(ApiError)
    await expect(result).rejects.toMatchObject({
      status: 413,
      message: t('forms.media_over_limit', { size: t('forms.size_kb', { size: 1 }) }),
    })
    expect(fetch).not.toHaveBeenCalled()
  })

  it('sends a file exactly equal to the limit', async () => {
    await expect(upload(new File([new Uint8Array(1024)], 'a.jpg'))).resolves.toEqual({ id: 'x' })
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(fetch.mock.calls[0][1].body.get('file').size).toBe(1024)
  })

  it('sends a file when the shell does not know the limit', async () => {
    delete window.ITK_ADMIN.upload
    await expect(upload(new File([new Uint8Array(2048)], 'a.jpg'))).resolves.toEqual({ id: 'x' })
    expect(fetch).toHaveBeenCalledTimes(1)
  })
})
