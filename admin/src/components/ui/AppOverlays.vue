<script setup>
// The one host of the single PrimeVue components that useToast.js and useConfirm.js talk to (SPEC 2.5): one <Toast> and one <ConfirmDialog>.
// Mounted once in App.vue and in views/TwoFactorEnrol.vue (the second root of the app, start.js). Without it a toast or a confirm() would wait for ever.
import { onBeforeUnmount, onMounted } from 'vue'
import Toast from 'primevue/toast'
import ConfirmDialog from 'primevue/confirmdialog'
import Button from 'primevue/button'
import Icon from './Icon.vue'
import { useLayer } from './overlayStack.js'
import { attachConfirmHost, confirmHidden, confirmShown, detachConfirmHost, dismissConfirm } from './useConfirm.js'
import { attachToastHost, detachToastHost, dismiss, TOAST_PT, toastGone } from './useToast.js'

// Escape over a confirmation: the layer answers false and closes the dialog; Dialog returns the focus by itself (restoreFocus false).
const confirmLayer = useLayer({ close: dismissConfirm, restoreFocus: false, scrollLock: true })
// ConfirmDialog hands its pt to the Dialog inside; the two hooks tell the adapter whether a Dialog is really drawn (it must finish hiding before a replacement is sent).
const CONFIRM_PT = { transition: { onEnter: confirmShown, onAfterLeave: confirmHidden } }
const gone = ({ message }) => toastGone(message.id)
const undo = (message) => { dismiss(message.id); message.undo() }

onMounted(() => { attachToastHost(); attachConfirmHost() })
onBeforeUnmount(() => { detachToastHost(); detachConfirmHost() })
</script>

<template>
  <Toast position="bottom-center" :pt="TOAST_PT" @close="gone" @life-end="gone">
    <template #message="{ message }">
      <Icon :name="message.severity === 'error' ? 'alert' : 'check'" class="itk-toast-icon" />
      <span class="itk-toast-text">{{ message.summary }}</span>
      <Button v-if="message.undo" variant="text" size="small" :label="message.undoLabel" @click="undo(message)" />
    </template>
  </Toast>
  <ConfirmDialog :style="{ width: '440px' }" :pt="CONFIRM_PT" v-bind="confirmLayer.bind" />
</template>
