// Helpers of the tests of overlays (jsdom): the coordinator, PopoverSheet, ActionMenu, the toast and confirm adapters. Import it in a test file with `// @vitest-environment jsdom`.
import { defineComponent, h, nextTick, ref } from 'vue'
import Dialog from 'primevue/dialog'
import Drawer from 'primevue/drawer'
import { vp } from '@/utils/viewport.js'
import { useLayer } from '@/components/ui/overlayStack.js'
import PopoverSheet from '@/components/ui/PopoverSheet.vue'
import { mountWithPrimeVue, resetOverlays } from './mountWithPrimeVue.js'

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

/** Waits until Vue has rendered and every Transition has finished (an element leaves the DOM after `hide`), then lets the pending microtasks and focus calls run. */
export async function settle() {
  await nextTick()
  await new Promise((resolve) => setTimeout(resolve, 10))
  for (let i = 0; i < 80 && document.querySelector(BUSY); i++) {
    await new Promise((resolve) => setTimeout(resolve, 25))
  }
  await nextTick()
  await new Promise((resolve) => setTimeout(resolve, 10))
}

/** One Escape key press as the browser sends it (PrimeVue reads event.code, the coordinator event.key). Returns the event. */
export function pressEscape(target = document.activeElement || document.body) {
  const event = new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true })
  target.dispatchEvent(event)
  return event
}

/** Mounts a render function as the component, with the host of toasts and confirmations (as App.vue does). */
export async function mountRender(render, { overlays = true, ...options } = {}) {
  const m = await mountWithPrimeVue({ render }, { overlays, ...options })
  await settle()
  return m
}

/** Back to a clean page and clean state of the viewport, the coordinator and the adapters. Call after unmount(). */
export async function resetAll() {
  vp.phone = false
  vp.touch = false
  vp.compact = false
  await resetOverlays()
  document.body.innerHTML = ''
  document.body.className = ''
  document.body.removeAttribute('style')
}

/**
 * A Dialog or a Drawer registered in the stack, as a screen does it. `state.open` is the caller's state (SPEC 7.8: `:visible` + `@update:visible`, never v-model).
 * Options: initial, content() (the slot), restoreFocus, drawerProps, onClose, modeless.
 */
export function makeLower(kind, state, { initial, content, restoreFocus = kind === 'drawer', drawerProps = {}, onClose, modeless = false } = {}) {
  return defineComponent({
    name: `Lower_${kind}`,
    setup() {
      const layer = useLayer({ close: () => { onClose?.(); state.open.value = false }, initial, restoreFocus, modeless, scrollLock: !modeless })
      return () => h(kind === 'dialog' ? Dialog : Drawer, {
        visible: state.open.value,
        'onUpdate:visible': (v) => { state.open.value = v },
        header: 'Editor',
        modal: true,
        closeOnEscape: false,
        blockScroll: true,
        ...(kind === 'drawer' ? { position: 'right', ...drawerProps } : {}),
        ...layer.bind,
      }, { default: () => content?.() ?? [h('input', { id: 'name', value: 'unsaved name' })] })
    },
  })
}

/** A button that opens a PopoverSheet; `refs.sheet` is the sheet. */
export function makePopoverTrigger(refs, { initial = '', content } = {}) {
  return defineComponent({
    name: 'PopTrigger',
    setup() {
      const sheet = ref(null)
      refs.sheet = sheet
      return () => [
        h('button', { id: 'anchor', onClick: (e) => sheet.value.toggle(e) }, 'Options'),
        h(PopoverSheet, { ref: sheet, initial, header: 'Options', class: 'pop-demo', style: { width: '200px' } }, { default: () => content?.() ?? h('button', { class: 'mi', id: 'remove' }, 'Remove') }),
      ]
    },
  })
}
