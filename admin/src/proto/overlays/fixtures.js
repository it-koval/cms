// Small components used by several overlay tests: a lower layer (Dialog or Drawer with an unsaved field) and a popover trigger.
import { defineComponent, h, ref } from 'vue'
import Dialog from 'primevue/dialog'
import Drawer from 'primevue/drawer'
import { useLayer } from './overlayStack.js'
import PopoverSheet from './PopoverSheet.vue'
import AppOverlaysProto from './AppOverlaysProto.vue'

/** Dialog or Drawer registered in the stack. `state.open` is the caller's state, as SPEC 7.8 wants (`:visible` + `@update:visible`, never v-model). */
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

/** Whole app of a test: AppOverlays first (as in App.vue), then the lower layer, then optional extras. */
export function appWith(children) {
  return () => h('div', [h(AppOverlaysProto), ...children()])
}

/** A button that opens a PopoverSheet; exposes `sheet` and the anchor. */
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
