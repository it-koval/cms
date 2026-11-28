// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { copyText } from './useClipboard.js'

const original = { clipboard: Object.getOwnPropertyDescriptor(navigator, 'clipboard'), secure: window.isSecureContext, exec: document.execCommand }
afterEach(() => {
  if (original.clipboard) Object.defineProperty(navigator, 'clipboard', original.clipboard); else delete navigator.clipboard
  Object.defineProperty(window, 'isSecureContext', { configurable: true, value: original.secure })
  document.execCommand = original.exec
})
const setSecure = (value) => Object.defineProperty(window, 'isSecureContext', { configurable: true, value })

describe('copyText', () => {
  it('uses the Clipboard API in a secure context', async () => {
    const writeText = vi.fn().mockResolvedValue()
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    setSecure(true)
    expect(await copyText('abc')).toBe(true)
    expect(writeText).toHaveBeenCalledWith('abc')
  })
  it('falls back to execCommand when the API refuses, and reports a failure when that fails too', async () => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: vi.fn().mockRejectedValue(new Error('no')) } })
    setSecure(true)
    document.execCommand = vi.fn().mockReturnValue(true)
    expect(await copyText('abc')).toBe(true)
    expect(document.execCommand).toHaveBeenCalledWith('copy')
    document.execCommand = vi.fn().mockReturnValue(false)
    expect(await copyText('abc')).toBe(false)
    expect(document.body.querySelector('textarea')).toBeNull()
  })
  it('works without the API in an insecure context', async () => {
    delete navigator.clipboard
    setSecure(false)
    document.execCommand = vi.fn().mockReturnValue(true)
    expect(await copyText('x')).toBe(true)
  })
})
