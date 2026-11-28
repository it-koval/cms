// Test helpers of the "theme" prototype (P1): a small, standards-minded resolver of CSS custom properties and colors for jsdom.
// jsdom's own getComputedStyle is not trusted here: it substitutes var() across scopes in a way real browsers do not (a custom property declared
// with var() on :root is resolved on :root, a descendant that overrides the inner variable does not change it). This file follows the CSS rules instead:
//   - a custom property is resolved on the element that declares it, and inherited as a RESOLVED value;
//   - var(--a, fallback) uses the fallback only when --a is not declared;
//   - color-mix(in srgb, A p%, B q%) is evaluated in premultiplied sRGB.
// What a real browser shows is checked by the live panel on #/__proto/theme (browserChecks.js).

/** Parses CSS text into [{ selector, media, decls: { prop: value } }]; @media blocks are flattened with their condition text. */
export function parseCss(text) {
  const rules = []
  const src = text.replace(/\/\*[\s\S]*?\*\//g, '')
  const walk = (from, to, media) => {
    let i = from
    while (i < to) {
      const open = src.indexOf('{', i)
      if (open < 0 || open >= to) break
      const head = src.slice(i, open).trim()
      let depth = 1
      let j = open + 1
      while (j < to && depth > 0) {
        if (src[j] === '{') depth++
        else if (src[j] === '}') depth--
        j++
      }
      const body = src.slice(open + 1, j - 1)
      if (head.startsWith('@media')) walk(open + 1, j - 1, head.slice(6).trim())
      else if (!head.startsWith('@')) rules.push({ selector: head, media, decls: parseDecls(body) })
      i = j
    }
  }
  walk(0, src.length, null)
  return rules
}

/** `a:b;c:d(e;f)` into { a: 'b', c: 'd(e;f)' } (semicolons inside parentheses and quotes do not split). */
export function parseDecls(body) {
  const out = {}
  let depth = 0
  let quote = ''
  let start = 0
  const push = (end) => {
    const part = body.slice(start, end)
    const colon = part.indexOf(':')
    if (colon > 0) out[part.slice(0, colon).trim()] = part.slice(colon + 1).trim().replace(/\s*!important$/, '')
  }
  for (let i = 0; i < body.length; i++) {
    const c = body[i]
    if (quote) { if (c === quote) quote = ''; continue }
    if (c === '"' || c === "'") quote = c
    else if (c === '(') depth++
    else if (c === ')') depth--
    else if (c === ';' && depth === 0) { push(i); start = i + 1 }
  }
  push(body.length)
  return out
}

/** All CSS rules of the document: every <style> element in order (PrimeVue injects its sheets as <style data-primevue-style-id>). */
export function documentRules(doc = document) {
  return [...doc.querySelectorAll('style')].flatMap((s) => parseCss(s.textContent || ''))
}

const matches = (el, selector) =>
  selector.split(',').some((part) => {
    const s = part.trim().replace(/^:host$/, ':root')
    try { return el.matches(s) } catch { return false }
  })

/**
 * The resolved value of the custom property `name` on `el`, or null when it is not declared anywhere up the tree.
 * `media(condition)` decides @media rules (default: they do not apply).
 */
export function customProp(el, name, { rules = documentRules(), media = () => false } = {}) {
  const resolveHere = (node, prop, seen) => {
    if (seen.includes(`${prop}@${node.nodeName}`)) return null
    const inline = parseDecls(node.getAttribute?.('style') || '')
    let raw = null
    for (const r of rules) {
      if (r.media && !media(r.media)) continue
      if (prop in r.decls && matches(node, r.selector)) raw = r.decls[prop]
    }
    if (prop in inline) raw = inline[prop]
    if (raw === null) return node.parentElement ? resolveHere(node.parentElement, prop, seen) : null
    return substitute(raw, (n) => resolveHere(node, n, [...seen, `${prop}@${node.nodeName}`]))
  }
  return resolveHere(el, name, [])
}

/** Replaces every var(--x[, fallback]) in `value` by lookup(--x) (or the fallback). Returns null if some variable is missing and has no fallback. */
export function substitute(value, lookup) {
  let out = value
  let guard = 0
  const re = /var\(\s*(--[\w-]+)\s*(?:,\s*((?:[^()]|\([^()]*\))*))?\)/
  while (guard++ < 200) {
    const m = re.exec(out)
    if (!m) break
    let v = lookup(m[1])
    if (v === null || v === undefined) v = m[2] !== undefined ? substitute(m[2].trim(), lookup) : null
    if (v === null) return null
    out = out.slice(0, m.index) + v + out.slice(m.index + m[0].length)
  }
  return out
}

/** The value of a declaration `prop` in the rule with exactly this selector text, resolved on `el` (var() chains followed). */
export function declared(el, selectorText, prop, opts = {}) {
  const rules = opts.rules || documentRules()
  const rule = [...rules].reverse().find((r) => r.selector === selectorText && prop in r.decls)
  if (!rule) return null
  return substitute(rule.decls[prop], (n) => customProp(el, n, { ...opts, rules }))
}

// ---- colors ----

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n))

/** Parses a color into { r, g, b, a } (0..255, a 0..1). Understands hex, rgb(a), color(srgb ...), transparent and color-mix(in srgb, ...). */
export function parseColor(input) {
  const s = String(input).trim().toLowerCase()
  if (s === 'transparent') return { r: 0, g: 0, b: 0, a: 0 }
  let m = /^#([0-9a-f]{3,8})$/.exec(s)
  if (m) {
    let h = m[1]
    if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join('')
    const n = (i) => parseInt(h.slice(i, i + 2), 16)
    return { r: n(0), g: n(2), b: n(4), a: h.length === 8 ? n(6) / 255 : 1 }
  }
  m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/.exec(s)
  if (m) return { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : +m[4] }
  m = /^color\(\s*srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+%?))?\s*\)$/.exec(s)
  if (m) return { r: +m[1] * 255, g: +m[2] * 255, b: +m[3] * 255, a: m[4] === undefined ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : +m[4] }
  m = /^color-mix\(\s*in\s+srgb\s*,(.*)\)$/.exec(s)
  if (m) return mixColors(splitTop(m[1]))
  throw new Error(`cannot parse color: ${input}`)
}

function splitTop(s) {
  const parts = []
  let depth = 0
  let start = 0
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '(') depth++
    else if (s[i] === ')') depth--
    else if (s[i] === ',' && depth === 0) { parts.push(s.slice(start, i).trim()); start = i + 1 }
  }
  parts.push(s.slice(start).trim())
  return parts
}

function mixColors([x, y]) {
  const split = (part) => {
    const m = /^(.*?)(?:\s+([\d.]+)%)?$/.exec(part)
    const lead = /^([\d.]+)%\s+(.*)$/.exec(part)
    if (lead) return { color: parseColor(lead[2]), p: parseFloat(lead[1]) }
    return { color: parseColor(m[1]), p: m[2] === undefined ? null : parseFloat(m[2]) }
  }
  const A = split(x)
  const B = split(y)
  if (A.p === null && B.p === null) { A.p = 50; B.p = 50 } else if (A.p === null) A.p = 100 - B.p
  else if (B.p === null) B.p = 100 - A.p
  const sum = A.p + B.p
  const wa = A.p / sum
  const wb = B.p / sum
  const alpha = A.color.a * wa + B.color.a * wb
  const pm = (k) => (A.color[k] * A.color.a * wa + B.color[k] * B.color.a * wb)
  const scale = sum < 100 ? sum / 100 : 1
  return alpha === 0 ? { r: 0, g: 0, b: 0, a: 0 } : { r: pm('r') / alpha, g: pm('g') / alpha, b: pm('b') / alpha, a: alpha * scale }
}

/** Paints `fg` over the opaque `bg`. */
export function over(fg, bg) {
  const a = fg.a
  return { r: fg.r * a + bg.r * (1 - a), g: fg.g * a + bg.g * (1 - a), b: fg.b * a + bg.b * (1 - a), a: 1 }
}

export const toHex = (c) => `#${[c.r, c.g, c.b].map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('')}`

const lin = (v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4 }
export const luminance = (c) => 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b)

/** WCAG contrast ratio of the text color `fg` on the background `bg` (alpha of fg is composited over bg). */
export function contrast(fg, bg) {
  const f = fg.a < 1 ? over(fg, bg) : fg
  const a = luminance(f)
  const b = luminance(bg)
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

/** True when the two colors are the same within 1/255 per channel (color-mix rounds). */
export const sameColor = (a, b) => ['r', 'g', 'b'].every((k) => Math.abs(a[k] - b[k]) <= 1.01) && Math.abs(a.a - b.a) < 0.01

// ---- lengths ----

/** Evaluates the three radius forms of SPEC 3.1: `0`, `Npx`, `max(0px, calc(Xpx - Npx))` (X is a px number already substituted). */
export function radiusPx(value) {
  const s = String(value).trim()
  let m = /^max\(\s*0px\s*,\s*calc\(\s*([\d.]+)px\s*-\s*([\d.]+)px\s*\)\s*\)$/.exec(s)
  if (m) return Math.max(0, +m[1] - +m[2])
  m = /^([\d.]+)(px)?$/.exec(s)
  if (m) return +m[1]
  throw new Error(`cannot evaluate radius: ${value}`)
}
