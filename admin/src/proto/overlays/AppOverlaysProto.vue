<script setup>
// Draft of ui/AppOverlays.vue (SPEC 2.2, 2.5): the one host of Toast and ConfirmDialog.
import { onBeforeUnmount, onMounted } from 'vue'
import Toast from 'primevue/toast'
import ConfirmDialog from 'primevue/confirmdialog'
import Button from 'primevue/button'
import { useLayer } from './overlayStack.js'
import { attachConfirmHost, detachConfirmHost, confirmShown, confirmHidden, dismissConfirm } from './confirmAdapter.js'
import { attachToastHost, detachToastHost, toastGone, dismiss, TOAST_PT } from './toastAdapter.js'

// Escape over a confirmation: the layer answers false and closes the dialog; Dialog returns focus by itself
const confirmLayer = useLayer({ close: dismissConfirm, restoreFocus: false, scrollLock: true })
const confirmPt = { transition: { onEnter: confirmShown, onAfterLeave: confirmHidden } }
const gone = ({ message }) => toastGone(message.id)
const undo = (message) => { dismiss(message.id); message.undo() }

onMounted(() => { attachToastHost(); attachConfirmHost() })
onBeforeUnmount(() => { detachToastHost(); detachConfirmHost() })
</script>

<template>
  <Toast position="bottom-center" :pt="TOAST_PT" @close="gone" @life-end="gone">
    <template #message="{ message }">
      <span class="ov-toast-text">{{ message.summary }}</span>
      <Button v-if="message.undo" variant="text" size="small" :label="message.undoLabel" @click="undo(message)" />
    </template>
  </Toast>
  <ConfirmDialog :style="{ width: '440px' }" :pt="confirmPt" v-bind="confirmLayer.bind" />
</template>
