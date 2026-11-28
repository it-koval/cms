// Test helper: mounts every PrimeVue component the theme touches so that PrimeVue injects the CSS of each (one <style> per component).
import { h, nextTick } from 'vue'
import Badge from 'primevue/badge'
import Button from 'primevue/button'
import Card from 'primevue/card'
import Dialog from 'primevue/dialog'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import ProgressBar from 'primevue/progressbar'
import Select from 'primevue/select'
import Tag from 'primevue/tag'
import Toast from 'primevue/toast'
import ToggleButton from 'primevue/togglebutton'
import ToggleSwitch from 'primevue/toggleswitch'
import { flushPromises } from '../flush.js'
import { mountProto } from '../testing.js'
import './matchMedia.js'

export const BUTTONS = {
  primary: {},
  secondary: { severity: 'secondary', outlined: true },
  danger: { severity: 'danger' },
  text: { text: true },
  link: { link: true },
  'outlined-primary': { outlined: true },
  'outlined-danger': { severity: 'danger', outlined: true },
  'text-secondary': { severity: 'secondary', text: true },
  'text-danger': { severity: 'danger', text: true },
}

/** Mounts the whole set inside the PrimeVue config of the prototypes. Returns what mountProto returns plus `refs` of the interesting elements. */
export async function mountAll({ code } = {}) {
  const mounted = await mountProto({ render: () => h('div', { class: 'all' }, [
      ...Object.entries(BUTTONS).map(([key, props]) => h(Button, { label: key, 'data-case': key, ...props })),
      ...['error', 'success', 'warn', 'info'].map((s) => h(Message, { severity: s, closable: false, 'data-msg': s }, () => s)),
      ...['primary', 'secondary', 'danger', 'success', 'warn', 'info'].map((s) => h(Tag, { value: s, severity: s === 'primary' ? undefined : s, 'data-tag': s })),
      h(Badge, { value: '3', 'data-badge': '' }),
      h(InputText, { modelValue: 'x', 'data-input': '' }),
      h(Select, { modelValue: 'a', options: ['a', 'b'] }),
      h(ToggleSwitch, { modelValue: true, 'data-switch': '' }),
      h(ToggleButton, { modelValue: true, onLabel: 'On', offLabel: 'Off' }),
      h(ProgressBar, { value: 40 }),
      h(Card, null, { content: () => 'card' }),
      h(Toast),
      h(Dialog, { visible: true, modal: true, header: 'Dialog' }, () => h(Button, { label: 'in dialog', 'data-case': 'in-dialog' })),
    ]),
  }, { code })
  await flushPromises()
  await nextTick()
  return mounted
}
