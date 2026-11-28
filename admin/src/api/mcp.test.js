import { beforeEach, describe, expect, it, vi } from 'vitest'

const http = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), post: vi.fn() }))
vi.mock('./http.js', () => ({ http }))

// While MCP is off, me/tokens answers 403: the console shows a red line for every request, so the answer is asked once.
describe('keys of the person (me/tokens) while MCP is off', () => {
  let mcp
  beforeEach(async () => { vi.clearAllMocks(); vi.resetModules(); mcp = await import('./mcp.js') })

  it('asks again after a 403 only when the administrator has switched MCP', async () => {
    http.get.mockRejectedValue(Object.assign(new Error('off'), { status: 403 }))
    await expect(mcp.mine()).rejects.toMatchObject({ status: 403 })
    await expect(mcp.mine()).rejects.toMatchObject({ status: 403 })
    expect(http.get).toHaveBeenCalledTimes(1)
    http.put.mockResolvedValue({ enabled: true })
    http.get.mockResolvedValue({ tokens: [] })
    await mcp.setEnabled(true)
    await expect(mcp.mine()).resolves.toEqual({ tokens: [] })
    expect(http.get).toHaveBeenCalledTimes(2)
  })

  it('does not remember other errors', async () => {
    http.get.mockRejectedValueOnce(Object.assign(new Error('boom'), { status: 500 })).mockResolvedValueOnce({ tokens: [] })
    await expect(mcp.mine()).rejects.toMatchObject({ status: 500 })
    await expect(mcp.mine()).resolves.toEqual({ tokens: [] })
  })
})
