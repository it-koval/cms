// The PrimeVue preset of the admin (SPEC 3.1): Aura on the CSS variables of the site theme (src/styles/tokens.css; the server sets the real values in <style id="itk-theme">).
// No literal theme colors: every color is var(--name), a {token} of PrimeVue or color-mix(in srgb, var(--a) N%, var(--b)); every radius is var(--name), {token}, 0 or max(0px, calc(var(--r) - Npx)).
// The component paths were checked against node_modules/@primeuix/themes/dist/aura/<component>/index.mjs. NOTE for any later change of the palette: palette() of @primeuix/styled
// turns a var() string into rubbish, so a palette must be given as ready hex values, never as var().
import { definePreset } from '@primeuix/themes'
import Aura from '@primeuix/themes/aura'

const brandSteps = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]

const BASE = {
  primitive: {
    borderRadius: {
      none: '0',
      xs: 'max(0px, calc(var(--r) - 4px))',
      sm: 'max(0px, calc(var(--r) - 2px))',
      md: 'var(--r)',
      lg: 'var(--r-lg)',
      xl: 'var(--r-lg)',
    },
  },
  semantic: {
    primary: Object.fromEntries(brandSteps.map((n) => [n, `var(--brand-${n})`])),
    focusRing: { width: '2px', style: 'solid', color: 'var(--cy)', offset: '2px', shadow: 'none' },
    formField: {
      borderRadius: '{border.radius.md}',
      paddingX: '10px',
      focusRing: { width: '0', style: 'none', color: 'transparent', offset: '0', shadow: '0 0 0 3px var(--cy-100)' },
    },
    colorScheme: {
      light: {
        surface: {
          0: 'var(--sheet)',
          50: 'var(--sheet-2)',
          100: 'var(--ground)',
          200: 'var(--hair-2)',
          300: 'var(--hair)',
          400: 'var(--ctl)',
          500: 'var(--ink-3)',
          600: 'var(--ink-2)',
          700: 'var(--ink-2)',
          800: 'var(--ink)',
          900: 'var(--ink)',
          950: 'var(--ink)',
        },
        primary: {
          color: 'var(--brand)',
          contrastColor: 'var(--brand-ink)',
          hoverColor: 'var(--cy-d)',
          activeColor: 'var(--cy-dd)',
        },
        highlight: {
          background: 'var(--cy-50)',
          focusBackground: 'var(--cy-100)',
          color: 'var(--brand-text-d)',
          focusColor: 'var(--cy-dd)',
        },
        mask: { background: 'var(--itk-mask-background)' },
        formField: {
          background: 'var(--sheet)',
          disabledBackground: 'var(--hair-2)',
          borderColor: 'var(--ctl)',
          hoverBorderColor: 'var(--ink-3)',
          focusBorderColor: 'var(--cy)',
          invalidBorderColor: 'var(--red)',
          color: 'var(--ink)',
          disabledColor: 'var(--itk-disabled-color)',
          placeholderColor: 'var(--ink-3)',
          iconColor: 'var(--ink-3)',
        },
        text: { color: 'var(--ink)', hoverColor: 'var(--ink)', mutedColor: 'var(--ink-2)', hoverMutedColor: 'var(--ink)' },
        content: { borderColor: 'var(--hair)' },
        overlay: {
          select: { borderColor: 'var(--hair)', shadow: 'var(--sh-2)' },
          popover: { borderColor: 'var(--hair)', shadow: 'var(--sh-2)' },
          modal: { borderColor: 'var(--hair)', shadow: 'var(--sh-3)' },
        },
      },
    },
  },
  // SPEC 3.1 "Компоненты": only what the semantic tokens cannot say.
  components: {
    button: {
      colorScheme: {
        light: {
          root: {
            danger: {
              background: 'var(--red)',
              borderColor: 'var(--red)',
              hoverBackground: 'color-mix(in srgb, var(--red) 85%, var(--ink))',
              hoverBorderColor: 'color-mix(in srgb, var(--red) 85%, var(--ink))',
              activeBackground: 'color-mix(in srgb, var(--red) 75%, var(--ink))',
              color: 'var(--itk-danger-ink)',
              hoverColor: 'var(--itk-danger-ink)',
            },
          },
          outlined: {
            primary: { color: 'var(--brand-text)' },
            secondary: { color: 'var(--ink)', borderColor: 'var(--hair)', hoverBackground: 'var(--sheet-2)', activeBackground: 'var(--hair-2)' },
            danger: { color: 'var(--red)', borderColor: 'var(--hair)', hoverBackground: 'var(--red-50)', activeBackground: 'var(--red-50)' },
          },
          text: {
            primary: { color: 'var(--brand-text)', hoverBackground: 'var(--cy-50)', activeBackground: 'var(--cy-100)' },
            secondary: { color: 'var(--ink-2)', hoverBackground: 'var(--sheet-2)', activeBackground: 'var(--hair-2)' },
            danger: { color: 'var(--red)', hoverBackground: 'var(--red-50)' },
          },
          link: { color: 'var(--brand-text)', hoverColor: 'var(--brand-text-d)', activeColor: 'var(--brand-text-d)' },
        },
      },
    },
    badge: {
      colorScheme: { light: { primary: { background: 'var(--accent)', color: 'var(--accent-ink)' } } },
    },
    message: {
      colorScheme: {
        light: {
          error: { background: 'var(--red-50)', color: 'var(--red)' },
          success: { background: 'var(--green-50)', color: 'var(--green)' },
          warn: { background: 'var(--amber-50)', color: 'var(--amber)' },
          info: { background: 'var(--cy-50)', color: 'var(--cy-dd)' },
        },
      },
    },
    toast: {
      colorScheme: {
        light: {
          error: { background: 'var(--red-50)', color: 'var(--red)' },
          success: { background: 'var(--green-50)', color: 'var(--green)' },
          warn: { background: 'var(--amber-50)', color: 'var(--amber)' },
          info: { background: 'var(--cy-50)', color: 'var(--cy-dd)' },
        },
      },
    },
    tag: {
      colorScheme: {
        light: {
          primary: { background: 'var(--cy)', color: 'var(--brand-ink)' },
          secondary: { background: 'var(--hair-2)', color: 'var(--ink-2)' },
          danger: { background: 'var(--red-50)', color: 'var(--red)' },
          success: { background: 'var(--green-50)', color: 'var(--green)' },
          warn: { background: 'var(--amber-50)', color: 'var(--amber)' },
          info: { background: 'var(--cy-50)', color: 'var(--cy-dd)' },
        },
      },
    },
    card: {
      root: { borderRadius: 'var(--r-lg)', shadow: 'var(--sh-1)' },
      body: { padding: '0', gap: '0' },
    },
  },
}

const SEVERITY = { error: 'red', success: 'green', warn: 'amber', info: 'cy' } // severity -> short name of the colors in tokens.css (--red, --red-50, ...)

const message = (name) => ({
  borderColor: `color-mix(in srgb, var(--${name}) 22%, var(--${name}-50))`,
  shadow: `0px 4px 8px 0px color-mix(in srgb, var(--${name}), transparent 96%)`,
  closeButton: { hoverBackground: `color-mix(in srgb, var(--${name}) 12%, var(--${name}-50))`, focusRing: { color: `var(--${name})` } },
})

const bySeverity = (extra) => Object.fromEntries(Object.entries(SEVERITY).map(([severity, name]) => [severity, { ...message(name), ...extra(name) }]))

/**
 * The tokens that still pointed at the built-in palettes of Aura ({red.200}, {green.100}, ...) after the SPEC 3.1 table: 3 of Button (danger), 28 of Message, 16 of Toast = 47.
 * Same allowed forms as the rest of the preset. Merged into `components` below, so no token of a component we use refers to a built-in palette (preset.test.js checks it).
 */
const GAP_FIX = {
  button: {
    colorScheme: {
      light: {
        root: { danger: { activeBorderColor: 'color-mix(in srgb, var(--red) 75%, var(--ink))', focusRing: { color: 'var(--red)' } } },
        text: { danger: { activeBackground: 'var(--red-50)' } },
      },
    },
  },
  message: { colorScheme: { light: bySeverity((name) => ({ outlined: { color: `var(--${name})`, borderColor: `var(--${name})` }, simple: { color: `var(--${name})` } })) } },
  toast: { colorScheme: { light: bySeverity(() => ({})) } },
}

const isObject = (value) => value && typeof value === 'object' && !Array.isArray(value)

function merge(a, b) {
  const out = { ...a }
  for (const [key, value] of Object.entries(b)) out[key] = isObject(value) && isObject(out[key]) ? merge(out[key], value) : value
  return out
}

const withGaps = { ...BASE, components: { ...BASE.components } }
for (const [component, tokens] of Object.entries(GAP_FIX)) withGaps.components[component] = merge(BASE.components[component], tokens)

export const ItkPreset = definePreset(Aura, withGaps)

const leaves = (obj) => Object.values(obj).flatMap((v) => (isObject(v) ? leaves(v) : [v]))

/** Names of the CSS variables of the site theme the preset refers to (and the ones of theme-preview tokens): the test checks each is declared in tokens.css or in the server fixture. */
export const PRESET_VARS = [...new Set(leaves(withGaps).flatMap((v) => [...String(v).matchAll(/var\((--[\w-]+)\)/g)].map((m) => m[1])))].sort()

const light = (component) => ItkPreset.components[component].colorScheme.light

// SPEC 3.5: the `dt` (scoped design tokens) of the components inside the theme preview .th-prev. Every value is var(--theme variable), resolved on the component itself,
// so it takes the draft variables the .th-prev container sets (the --p-* variables live on :root and would show the saved theme). The tokens listed are the ones whose Aura default
// reaches the brand through a ROOT-level semantic variable (--p-primary-color and the like); the dt replaces each of them by the variable itself.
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

/** { button: { primary, secondary, text }, tag: { primary, secondary }, badge, inputtext, message } as `dt` objects, from the same table as the preset. */
export function previewTokens() {
  const button = light('button')
  return {
    button: {
      primary: { root: { borderRadius: 'var(--r)' }, colorScheme: { light: { root: { primary: primaryButton } } } },
      secondary: { root: { borderRadius: 'var(--r)' }, colorScheme: { light: { outlined: { secondary: button.outlined.secondary } } } },
      text: { root: { borderRadius: 'var(--r)' }, colorScheme: { light: { text: { primary: button.text.primary } } } },
    },
    tag: {
      primary: { root: { borderRadius: 'var(--r)' }, colorScheme: { light: { primary: light('tag').primary } } },
      secondary: { root: { borderRadius: 'var(--r)' }, colorScheme: { light: { secondary: light('tag').secondary } } },
    },
    badge: { root: { borderRadius: 'var(--r)' }, colorScheme: { light: { primary: light('badge').primary } } },
    inputtext: { root: { borderRadius: 'var(--r)', background: 'var(--sheet)', borderColor: 'var(--ctl)', color: 'var(--ink)' } },
    message: { root: { borderRadius: 'var(--r)' }, colorScheme: { light: { info: light('message').info } } },
  }
}
