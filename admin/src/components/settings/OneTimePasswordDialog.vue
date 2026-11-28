<script setup>
// The one-time password of another person (after «Пригласить пользователя» and «Сбросить пароль» when the site cannot send mail, or when the letter did not go: `mailError`).
// The administrator sees the password here, once, and passes it on himself. Closing the window forgets it: the server does not keep it in plain text.
import { computed } from 'vue'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import InputGroup from 'primevue/inputgroup'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import Icon from '@/components/ui/Icon.vue'
import { useLayer } from '@/components/ui/overlayStack.js'
import { STATUS_PT } from './messagePt.js'
import { useClipboard } from './useClipboard.js'
import { t } from '@/i18n/index.js'

const props = defineProps({
  open: { type: Boolean, default: false },
  name: { type: String, default: '' },
  email: { type: String, default: '' },
  password: { type: String, default: '' },
  invite: { type: Boolean, default: false }, // a new person (true) or a reset for an existing one
  mailError: { type: String, default: '' }, // why the letter with a link did not go (mail is set up, but the queue refused)
})
const emit = defineEmits(['update:open'])
const clipboard = useClipboard()

const title = computed(() => (props.invite ? t('people.otp_added') : t('people.otp_new')))
const copy = () => clipboard.copy(props.password, t('people.otp_copied'), t('people.otp_copy_failed'))
const close = () => emit('update:open', false)
// Escape closed the window before (Modal called `close`); a click on the mask does not: the password is shown once
const layer = useLayer({ close, initial: '#otp-copy', restoreFocus: false })
</script>

<template>
  <Dialog :visible="open" modal :header="title" :style="{ width: '480px' }" :close-on-escape="false" v-bind="layer.bind" @update:visible="(v) => !v && close()">
    <p class="otp-who"><b>{{ name || email }}</b><template v-if="name && email"> · <span class="muted">{{ email }}</span></template></p>
    <div class="otp-box">
      <label class="sr" for="otp-pass">{{ t('people.otp_label') }}</label>
      <InputGroup>
        <InputText id="otp-pass" class="otp-pass" type="text" readonly :model-value="password" autocomplete="off" spellcheck="false" @focus="$event.target.select()" />
        <Button id="otp-copy" type="button" variant="outlined" severity="secondary" :label="t('people.otp_copy')" @click="copy">
          <template #icon="slot"><Icon :class="slot.class" name="copy" size="s14" /></template>
        </Button>
      </InputGroup>
    </div>
    <Message v-if="mailError" class="otp-mail" severity="warn" :closable="false" :pt="STATUS_PT">
      <template #icon><Icon name="alert" size="s16" /></template>
      {{ t('people.otp_mail_failed', { error: mailError }) }}
    </Message>
    <p class="otp-note">{{ t('people.otp_note') }}</p>
    <Message severity="info" :closable="false" :pt="STATUS_PT">
      <template #icon><Icon name="info" size="s16" /></template>
      {{ t('people.otp_once', { reset: t('people.drawer_reset_pw') }) }}
    </Message>
    <template #footer>
      <Button type="button" :label="t('people.otp_done')" @click="close" />
    </template>
  </Dialog>
</template>

<style scoped>
.otp-who { margin: 0 0 12px; }
.otp-box { margin-bottom: 12px; }
.otp-box :deep(.otp-pass) { flex: 1; min-width: 0; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: var(--t-md); letter-spacing: .04em; }
.otp-note { margin: 0 0 12px; line-height: 1.45; }
.otp-mail { margin-bottom: 12px; }
</style>
