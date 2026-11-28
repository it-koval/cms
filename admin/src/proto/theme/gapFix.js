// PROPOSAL (not in the SPEC): overrides for the 47 tokens that keep pointing at Aura's built-in palettes after the SPEC 3.1 table (see gaps.test.js).
// Same forms as the SPEC allows: var(--name), {token}, color-mix(in srgb, ...). Nothing here is applied to ItkPreset; gaps.test.js merges it to prove it closes the list.
const SEVERITY = { error: 'red', success: 'green', warn: 'amber', info: 'cy' }
const ink = { red: 'red', green: 'green', amber: 'amber', cy: 'cy' }

const message = (name) => ({
  borderColor: `color-mix(in srgb, var(--${ink[name]}) 22%, var(--${name}-50))`,
  shadow: `0px 4px 8px 0px color-mix(in srgb, var(--${ink[name]}), transparent 96%)`,
  closeButton: { hoverBackground: `color-mix(in srgb, var(--${ink[name]}) 12%, var(--${name}-50))`, focusRing: { color: `var(--${ink[name]})` } },
})

const fromSeverities = (extra) => Object.fromEntries(Object.entries(SEVERITY).map(([sev, name]) => [sev, { ...message(name), ...extra(name) }]))

export const GAP_FIX = {
  button: {
    colorScheme: {
      light: {
        root: { danger: { activeBorderColor: 'color-mix(in srgb, var(--red) 75%, var(--ink))', focusRing: { color: 'var(--red)' } } },
        text: { danger: { activeBackground: 'var(--red-50)' } },
      },
    },
  },
  message: { colorScheme: { light: fromSeverities((name) => ({ outlined: { color: `var(--${ink[name]})`, borderColor: `var(--${ink[name]})` }, simple: { color: `var(--${ink[name]})` } })) } },
  toast: { colorScheme: { light: fromSeverities(() => ({})) } },
}
