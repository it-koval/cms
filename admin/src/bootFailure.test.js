// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import * as i18n from './i18n/index.js'
import { showBootFailure } from './bootFailure.js'

let reload
beforeEach(() => {
  document.body.innerHTML = '<div id="app">old</div>'
  vi.spyOn(console, 'error').mockImplementation(() => {})
  reload = vi.fn()
  vi.stubGlobal('location', { ...window.location, reload })
})
afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); vi.unstubAllGlobals() })

it('replaces the empty app with a translated error and reloads only on click', () => {
  const error = new Error('x <b>')
  showBootFailure(error)
  const root = document.getElementById('app')
  expect(root.querySelector('[role="alert"]')).toBeTruthy()
  expect(root.querySelector('h1').textContent).toBe(i18n.t('core.app_open_failed'))
  expect(root.querySelector('p').textContent).toBe('x <b>')
  expect(root.querySelector('p').style.overflowWrap).toBe('anywhere')
  expect(root.querySelector('b')).toBeNull()
  expect(root.textContent).not.toContain('old')
  const button = root.querySelector('button')
  expect(button.type).toBe('button')
  expect(button.style.minHeight).toBe('44px')
  expect(button.textContent).toBe(i18n.t('core.reload'))
  expect(console.error).toHaveBeenCalledWith(error)
  expect(reload).not.toHaveBeenCalled()
  button.click()
  expect(reload).toHaveBeenCalledTimes(1)
})

it('uses the body if the app root is missing', () => {
  document.body.replaceChildren()
  showBootFailure('boom')
  expect(document.body.querySelector('[role="alert"] p').textContent).toBe('boom')
  expect(reload).not.toHaveBeenCalled()
})

it('uses English when the catalogue has not loaded', () => {
  vi.spyOn(i18n, 't').mockImplementation((key) => key)
  showBootFailure(new Error('boom'))
  expect(document.querySelector('h1').textContent).toBe('Could not open the admin panel')
  expect(document.querySelector('button').textContent).toBe('Reload the page')
})
