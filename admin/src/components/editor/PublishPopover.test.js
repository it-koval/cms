// @vitest-environment jsdom
// SPEC 4.4.3, 13.3: publishing takes two actions: the click on «Опубликовать» in the top bar opens the panel and puts the focus on the main button, the second click publishes.
// The list of changes is a Menu: the label of a row is its aria-label, so it holds the whole line (name · what · old → new).
import { h, provide, reactive } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { resetAll, settle } from '@/test/overlayKit.js'
import { t } from '@/i18n/index.js'
import PublishPopover from './PublishPopover.vue'
import { EDITOR_KEY, EDITOR_UI_KEY } from './editorState.js'

let mounted
afterEach(async () => { await settle(); mounted?.unmount(); mounted = null; await resetAll() })

async function open(extra = {}) {
  const ed = reactive({
    canPublish: true, locale: 'ru', locales: {}, changes: [{ name: 'Герой', label: 'Заголовок', val: 'Новый', old: 'Старый', sec: { id: 's1' }, kind: 'text' }, { name: 'Страница', label: 'Название', val: '', old: '', sec: null, kind: 'meta' }],
    errors: [], sections: [{ id: 's1' }], hasFields: false, hasH1: true, published: { id: 'v1' }, pageTitle: 'Главная', page: { url: '/' }, template: null,
    publish: vi.fn(async () => ({ ok: true })), submit: vi.fn(async () => ({ ok: true })), ...extra,
  })
  const ui = { gotoChange: vi.fn(), gotoError: vi.fn() }
  const refs = {}
  const Host = {
    setup() {
      provide(EDITOR_KEY, ed)
      provide(EDITOR_UI_KEY, ui)
      return () => [h('button', { id: 'pubBtn', onClick: (e) => refs.pop.toggle(e) }, 'Опубликовать'), h(PublishPopover, { ref: (r) => { refs.pop = r } })]
    },
  }
  mounted = await mountWithPrimeVue(Host, { overlays: true })
  await settle()
  const btn = document.querySelector('#pubBtn')
  btn.focus()
  btn.click()
  await settle()
  return { ed, ui, btn }
}

describe('PublishPopover', () => {
  it('opens on one click with the focus on the main button, the second click publishes', async () => {
    const { ed } = await open()
    const main = document.querySelector('.pub-pop [data-initial]')
    expect(main).not.toBeNull()
    expect(document.activeElement).toBe(main)
    main.click()
    await settle()
    expect(ed.publish).toHaveBeenCalledTimes(1)
    expect(document.querySelector('.pub-pop')).toBeNull()
  })

  it('a role without the right to publish sends the version instead', async () => {
    const { ed } = await open({ canPublish: false })
    document.querySelector('.pub-pop [data-initial]').click()
    await settle()
    expect(ed.submit).toHaveBeenCalledTimes(1)
    expect(ed.publish).not.toHaveBeenCalled()
  })

  it('a row of the list reads as the whole line for a screen reader, not only the section name', async () => {
    await open()
    const rows = [...document.querySelectorAll('.pub-pop [role=menuitem]')]
    expect(rows[0].getAttribute('aria-label')).toBe('Герой · Заголовок · Старый → Новый')
    // a row without old and new values keeps just the name and the subject
    expect(rows[1].getAttribute('aria-label')).toBe('Страница · Название')
  })

  it('«Не сейчас» closes the panel and publishes nothing', async () => {
    const { ed } = await open()
    document.querySelector(`.pub-pop button[type=button]:not([data-initial])`)
    const later = [...document.querySelectorAll('.pub-pop button')].find((b) => b.textContent.includes(t('editor.pub_not_now')))
    later.click()
    await settle()
    expect(ed.publish).not.toHaveBeenCalled()
    expect(document.querySelector('.pub-pop')).toBeNull()
  })
})
