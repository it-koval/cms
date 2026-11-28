// Draft of previewTokens() (SPEC 3.5): the `dt` (scoped design tokens) of the components inside the theme preview .th-prev.
// Every value is var(--theme variable): it is resolved on the component itself, so it takes the draft variables that the .th-prev container sets.
// The tokens listed are the ones whose Aura default reaches the brand through a ROOT-level semantic variable (--p-primary-color and the like).
// Those are resolved on :root and would show the saved theme, not the draft; the dt replaces each of them by the variable itself.
// The table is the one of the preset (SPEC 3.1): button/tag/badge/message come from the preset's `components`, the primary-family tokens are added here.
import { ItkPreset } from '../preset.js'

const light = (name) => ItkPreset.components[name].colorScheme.light

const primaryButton = {
  background: 'var(--brand)',
  borderColor: 'var(--brand)',
  hoverBackground: 'var(--cy-d)',
  hoverBorderColor: 'var(--cy-d)',
  activeBackground: 'var(--cy-dd)',
  activeBorderColor: 'var(--cy-dd)',
  color: 'var(--brand-ink)',
  hoverColor: 'var(--brand-ink)',
  activeColor: 'var(--brand-ink)',
  focusRing: { color: 'var(--cy)', shadow: 'none' },
}

/** { button: { primary, secondary, text }, tag: { primary, secondary }, badge, inputtext, message } as `dt` objects. */
export function previewTokens() {
  const btn = light('button')
  return {
    button: {
      primary: { root: { borderRadius: 'var(--r)' }, colorScheme: { light: { root: { primary: primaryButton } } } },
      secondary: { root: { borderRadius: 'var(--r)' }, colorScheme: { light: { outlined: { secondary: btn.outlined.secondary } } } },
      text: { root: { borderRadius: 'var(--r)' }, colorScheme: { light: { text: { primary: btn.text.primary } } } },
    },
    tag: {
      primary: { root: { borderRadius: 'var(--r)' }, colorScheme: { light: { primary: light('tag').primary } } },
      secondary: { root: { borderRadius: 'var(--r)' }, colorScheme: { light: { secondary: light('tag').secondary } } },
    },
    badge: { root: { borderRadius: 'var(--r)' }, colorScheme: { light: { primary: light('badge').primary } } },
    inputtext: {
      root: { borderRadius: 'var(--r)', background: 'var(--sheet)', borderColor: 'var(--ctl)', color: 'var(--ink)' },
    },
    message: { root: { borderRadius: 'var(--r)' }, colorScheme: { light: { info: light('message').info } } },
  }
}
