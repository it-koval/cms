// Helpers shared by the overlay prototype tests (jsdom).
import { nextTick } from 'vue'
import { vp } from '@/utils/viewport.js'
import { mountProto } from '../testing.js'
import { resetLayers } from './overlayStack.js'
import { resetConfirm } from './confirmAdapter.js'
import { resetToast } from './toastAdapter.js'

// jsdom has no matchMedia (Select asks for it on mount); a never-matching stub is enough
if (typeof window !== 'undefined' && !window.matchMedia) {
  window.matchMedia = (query) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })
}

// Popover and Select panels observe their content size
if (typeof window !== 'undefined' && !window.ResizeObserver) {
  window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
  globalThis.ResizeObserver = window.ResizeObserver
}

// the mask of Dialog and Drawer keeps `p-overlay-mask-enter-active` for good in jsdom (it is removed on animationend), so it does not count
const BUSY = '[class*="-enter-active"]:not(.p-overlay-mask), [class*="-leave-active"]:not(.p-overlay-mask)'

/**
 * Waits until Vue has rendered and every Transition has finished: PrimeVue's theme CSS gives overlays real enter/leave durations
 * (jsdom applies injected style sheets), so an element leaves the DOM ~150 ms after `hide`. Polls until no element carries an
 * enter-active or leave-active class (at most 2 s), then lets pending microtasks and the focus calls of onAfterEnter run.
 */
export async function settle() {
  await nextTick()
  await new Promise((resolve) => setTimeout(resolve, 10))
  for (let i = 0; i < 80 && document.querySelector(BUSY); i++) {
    await new Promise((resolve) => setTimeout(resolve, 25))
  }
  await nextTick()
  await new Promise((resolve) => setTimeout(resolve, 10))
}

/** One Escape key press as the browser sends it (PrimeVue reads event.code, our coordinator event.key). Returns the event. */
export function pressEscape(target = document.activeElement || document.body) {
  const event = new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true })
  target.dispatchEvent(event)
  return event
}

/** Mounts a render-function component inside the PrimeVue config of the prototypes. */
export async function mountRender(render, options) {
  const m = await mountProto({ render }, options)
  await settle()
  return m
}

/** Direct children of body that are overlays or panels, with their computed z-index. */
export function bodyLayers() {
  return [...document.body.children]
    .filter((el) => el !== undefined && !el.hasAttribute('data-test-host'))
    .map((el) => ({ el, cls: el.className, z: parseInt(getComputedStyle(el).zIndex, 10) || 0 }))
}

export function resetAll() {
  vp.phone = false
  vp.touch = false
  vp.compact = false
  resetLayers()
  resetConfirm()
  resetToast()
  document.body.innerHTML = ''
  document.body.className = ''
  document.body.removeAttribute('style')
}
