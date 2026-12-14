// The app or its UI dependencies may not have loaded: the last-resort screen uses only the DOM.
import { t } from './i18n/index.js'

const say = (value, fallback) => (value && !/^core\./.test(value) ? value : fallback)

export function showBootFailure(e) {
  console.error(e)
  const root = document.getElementById('app') || document.body
  root.replaceChildren()
  const alert = document.createElement('div')
  alert.setAttribute('role', 'alert')
  alert.style.cssText = 'max-width:520px;margin:18vh auto 0;padding:16px'
  const title = document.createElement('h1')
  title.style.fontSize = 'var(--t-lg, 1.35rem)'
  title.textContent = say(t('core.app_open_failed'), 'Could not open the admin panel')
  const reason = document.createElement('p')
  reason.style.overflowWrap = 'anywhere'
  reason.textContent = String((e && e.message) || e)
  const reload = document.createElement('button')
  reload.type = 'button'
  reload.style.minHeight = '44px'
  reload.textContent = say(t('core.reload'), 'Reload the page')
  reload.addEventListener('click', () => window.location.reload())
  alert.append(title, reason, reload)
  root.append(alert)
}
