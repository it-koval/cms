// The variables of the site theme for the prototype: the real src/styles/tokens.css plus what SPEC 3.1/3.2 adds to it in stage E1
// (--itk-* colors and sizes, --brand-50..950, --accent-50..950). The server (AdminTheme::vars) makes the real values from brand, accent and radius;
// here a small stand-in with the same names and the same promises (ink = the better of white/dark, text = darkened until it reads 4.5:1 on white) lets
// the prototype run a dark, a light and a mid brand without a server. The numbers of the ladder are not the server's (OKLCH); only names and contrast rules matter here.
import { PROTO_CSS } from './protoCss.js'
import { contrast, parseColor, parseCss, toHex } from './cssResolve.js'

const WHITE = '#ffffff'
const DARK = '#14181c'

/** :root declarations of the real tokens.css. Filled by loadTokens(text): the page passes `tokens.css?raw`, the tests pass the file read with fs (vitest does not read .css). */
export const TOKENS = {}
export function loadTokens(text) {
  Object.assign(TOKENS, ...parseCss(text).filter((r) => r.selector === ':root').map((r) => r.decls))
}

/** SPEC 3.1: the new variables of tokens.css (mobile first); the same file also holds the media blocks and the size rules (protoCss.js). */
export const ITK_BASE = parseCss(PROTO_CSS).find((r) => r.selector === ':root' && !r.media).decls

const mix = (a, b, pctB) => {
  const x = parseColor(a)
  const y = parseColor(b)
  const k = pctB / 100
  return toHex({ r: x.r * (1 - k) + y.r * k, g: x.g * (1 - k) + y.g * k, b: x.b * (1 - k) + y.b * k })
}

const inkOn = (hex) => (contrast(parseColor(WHITE), parseColor(hex)) >= contrast(parseColor(DARK), parseColor(hex)) ? WHITE : DARK)

/** The color itself as text on every color of `bgs`, darkened (toward black) until it reads at `min`:1 on all of them (the server's Palette::textOn). */
function readable(hex, bgs = [WHITE], min = 4.5) {
  let c = hex
  for (let i = 0; i < 80 && bgs.some((bg) => contrast(parseColor(c), parseColor(bg)) < min); i++) c = mix(c, '#000000', 4)
  return c
}

/** A color that keeps `min`:1 against `ink` (the text on it): moved toward white when the ink is dark, toward black when it is white (Palette::readableOn). */
function readableOn(hex, ink, min = 4.5) {
  let c = hex
  const to = ink === WHITE ? '#000000' : '#ffffff'
  for (let i = 0; i < 80 && contrast(parseColor(c), parseColor(ink)) < min; i++) c = mix(c, to, 4)
  return c
}

const STEPS = { 50: ['#ffffff', 92], 100: ['#ffffff', 82], 200: ['#ffffff', 64], 300: ['#ffffff', 44], 400: ['#ffffff', 22], 500: [null, 0], 600: ['#000000', 14], 700: ['#000000', 28], 800: ['#000000', 42], 900: ['#000000', 56], 950: ['#000000', 70] }

/** brand-50..950 (names as SPEC 3.2; values a stand-in). */
export function ladder(hex, name = 'brand') {
  return Object.fromEntries(Object.entries(STEPS).map(([step, [to, pct]]) => [`--${name}-${step}`, to ? mix(hex, to, pct) : hex]))
}

/** The variables a theme of { brand, accent, radius } sets, same names as AdminTheme::vars(). */
export function themeVars({ brand, accent = '#C8217A', radius = 6 }) {
  const b = ladder(brand)
  const a = ladder(accent, 'accent')
  const bText = readable(brand, [WHITE, b['--brand-50']])
  const aText = readable(accent, [WHITE, a['--accent-50']])
  const d = readableOn(mix(brand, '#000000', 20), inkOn(brand))
  const vars = {
    '--cy': brand, '--cy-d': d, '--cy-dd': readable(mix(brand, '#000000', 36), [b['--brand-50']], 7), '--cy-50': b['--brand-50'], '--cy-100': b['--brand-100'], '--cy-200': b['--brand-200'],
    '--brand': brand, '--brand-ink': inkOn(brand), '--brand-text': bText, '--brand-text-d': readable(mix(bText, '#000000', 18), [WHITE, b['--brand-50']]),
    '--mag': accent, '--mag-d': mix(accent, '#000000', 20), '--mag-50': a['--accent-50'], '--mag-100': a['--accent-100'],
    '--accent': accent, '--accent-ink': inkOn(accent), '--accent-text': aText, '--accent-text-d': readable(mix(aText, '#000000', 18), [WHITE, a['--accent-50']]),
    ...b, ...a,
    '--r': `${radius}px`, '--r-lg': `${radius + 4}px`,
  }
  // the default brand and accent keep the hand-tuned values of tokens.css, as AdminTheme does (HAND_BRAND, HAND_ACCENT)
  if (TOKENS['--brand'] && brand.toLowerCase() === TOKENS['--brand'].toLowerCase()) {
    for (const name of ['--cy-d', '--cy-dd', '--cy-50', '--cy-100', '--cy-200', '--brand-ink', '--brand-text', '--brand-text-d']) vars[name] = TOKENS[name]
  }
  if (TOKENS['--accent'] && accent.toLowerCase() === TOKENS['--accent'].toLowerCase()) {
    for (const name of ['--mag-d', '--mag-50', '--mag-100', '--accent-ink', '--accent-text', '--accent-text-d']) vars[name] = TOKENS[name]
  }
  return vars
}

/** Every variable of the site for a theme: tokens.css, the new --itk-* ones, then the theme (as the server's <style id="itk-theme"> comes last). */
export const siteVars = (theme) => ({ ...TOKENS, ...ITK_BASE, ...themeVars(theme) })

/** Brands the prototype tries: the built-in one, a dark, a purple (the example of SPEC 3.4.2), a mid orange (white fails, dark ink wins), a light yellow. */
export const BRANDS = {
  default: '#0B5D80',
  dark: '#1A237E',
  purple: '#7a1fa2',
  orange: '#E8590C',
  light: '#F2C94C',
}

/** `:root{...}` text for a set of variables (what AdminTheme::css() makes). */
export const rootCss = (vars) => `:root{${Object.entries(vars).map(([k, v]) => `${k}:${v}`).join(';')}}`
