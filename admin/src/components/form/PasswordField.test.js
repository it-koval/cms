// @vitest-environment jsdom
// D5 of the browser acceptance: the show / hide button of a password field is a Button of 44 px on a phone, not the 16 px icon of toggleMask.
import { h, ref } from 'vue'
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'
import { mountWithPrimeVue } from '@/test/mountWithPrimeVue.js'
import { resetAll, settle } from '@/test/overlayKit.js'
import { t } from '@/i18n/index.js'
import PasswordField from './PasswordField.vue'

let mounted
afterEach(async () => { await settle(); mounted?.unmount(); mounted = null; await resetAll() })

describe('PasswordField', () => {
  it('keeps the value, hints and id, and toggles only the visibility', async () => {
    const value = ref('secret')
    mounted = await mountWithPrimeVue({ render: () => h(PasswordField, { modelValue: value.value, inputId: 'x', inputProps: { autocomplete: 'new-password' }, 'onUpdate:modelValue': (v) => { value.value = v } }) })
    await settle()
    const input = mounted.root.querySelector('#x')
    expect(input.type).toBe('password')
    expect(input.getAttribute('autocomplete')).toBe('new-password')
    input.value = 'changed'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    expect(value.value).toBe('changed')
    mounted.root.querySelector('.pwf-toggle').click()
    await settle()
    expect(input.type).toBe('text')
    expect(input.value).toBe('changed')
  })

  it('names the button in all three languages (the keys exist) and does not use the mask icon of PrimeVue', async () => {
    mounted = await mountWithPrimeVue({ render: () => h(PasswordField, { modelValue: '', inputId: 'y' }) })
    await settle()
    expect(mounted.root.querySelector('[data-pc-section=maskicon], [data-pc-section=unmaskicon]')).toBeNull()
    expect(t('primevue.aria_password_show')).not.toBe('primevue.aria_password_show')
    for (const lang of ['en', 'ru', 'kk']) {
      const json = JSON.parse(readFileSync(`src/i18n/${lang}/primevue.json`, 'utf8'))
      expect(json['primevue.aria_password_show'], lang).toBeTruthy()
      expect(json['primevue.aria_password_hide'], lang).toBeTruthy()
    }
  })

  it('the button is a 44 px target on a phone: an icon-only Button, sized by the button variable of tokens.css', () => {
    const prime = readFileSync('src/styles/prime.css', 'utf8')
    const tokens = readFileSync('src/styles/tokens.css', 'utf8')
    expect(prime).toContain('.p-button-icon-only{width:var(--itk-btn-h)}')
    expect(prime).toMatch(/\.p-button\{min-height:var\(--itk-btn-h\)/)
    expect(tokens).toMatch(/--itk-btn-h:\s*44px/)
  })
})
