// DRAFT of the PrimeVue preset (SPEC.md 3.1). The "theme" group refined it (the `components` block, group P1); the other groups do not change it.
// No literal theme colors: every color is var(--name), a {token} reference or color-mix(). The variables come from the site theme (styles/tokens.css).
import { definePreset } from '@primeuix/themes'
import Aura from '@primeuix/themes/aura'

const brandSteps = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]

export const ItkPreset = definePreset(Aura, {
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
  // SPEC 3.1 "Компоненты": only what the semantic tokens cannot say. The paths were checked against node_modules/@primeuix/themes/dist/aura/<component>.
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
})
