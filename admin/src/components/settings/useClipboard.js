// Copying a text to the clipboard, in one place (it was five copies: McpPanel, MenusEditor, OneTimePasswordDialog, TwoFactorPanel, MyTokens).
//   const { copy } = useClipboard()
//   await copy(text, t('x.copied'), t('x.copy_failed'))   // a toast with the done text, or the error text; returns true / false
// The Clipboard API needs a secure context (https or localhost): elsewhere, and where it refuses, an invisible textarea and execCommand('copy') are the way.
import { useToast } from '@/components/ui/useToast.js'

/** Puts `text` on the clipboard. Returns true when it got there, false when no way worked. */
export async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch (e) {
    // fall through to the textarea way
  }
  try {
    const box = document.createElement('textarea')
    box.value = text
    box.setAttribute('readonly', '')
    box.style.position = 'fixed'
    box.style.opacity = '0'
    document.body.appendChild(box)
    box.select()
    const ok = typeof document.execCommand === 'function' && document.execCommand('copy')
    box.remove()
    return !!ok
  } catch (e) {
    return false
  }
}

export function useClipboard() {
  const toast = useToast()
  async function copy(text, done, failed) {
    const ok = await copyText(text)
    if (ok) toast.show(done)
    else toast.error(failed)
    return ok
  }
  return { copy }
}
