// Finds the pairs of CSS rules whose winner changed when the global styles moved into CSS layers (SPEC 3.3).
// A rule outside any layer (scoped and global <style> of a .vue file) always beats a rule in a layer (src/styles/*.css, readOnly.css),
// whatever the specificity. Before the layers the winner was the higher specificity. A pair is a candidate when:
//   the layered rule had the HIGHER specificity (it used to win and now loses),
//   both set the same property (a shorthand and its longhand count as the same),
//   the last compound selectors of both can match one element (they share a class or id, or the same tag), and
//   their media conditions can be true at the same time (width ranges are compared), and
//   the two values differ (the same property with the same text is not a change), and no rule of the same file repeats the override (a fix).
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import postcss from 'postcss'
import selectorParser from 'postcss-selector-parser'
import { parse as parseSfc } from '@vue/compiler-sfc'

export const LAYERED_FILES = ['src/components/ui/readOnly.css']
export const LAYERED_DIR = 'src/styles'
const SKIPPED_LAYERED = ['layers.css', 'tokens.css'] // the layer statement and :root custom properties: no element can be in conflict

const cmp = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]

/** Specificity [ids, classes, tags] of a selector. :is/:not/:has take their most specific argument, :where counts for nothing. */
function specificity(sel) {
  const copy = sel.clone()
  let extra = [0, 0, 0]
  copy.walkPseudos((p) => {
    const name = p.value.toLowerCase()
    if (name === ':where') { p.remove() }
    else if ([':is', ':not', ':has', ':matches'].includes(name)) {
      let best = [0, 0, 0]
      p.nodes.forEach((s) => { const x = specificity(s); if (cmp(x, best) > 0) best = x })
      extra = add(extra, best)
      p.remove()
    }
  })
  let s = [0, 0, 0]
  copy.walk((n) => {
    if (n.type === 'id') s[0]++
    else if (n.type === 'class' || n.type === 'attribute') s[1]++
    else if (n.type === 'tag') s[2]++
    else if (n.type === 'pseudo') (n.value.startsWith('::') || [':before', ':after', ':first-line', ':first-letter'].includes(n.value)) ? s[2]++ : s[1]++
  })
  return add(s, extra)
}

/** The last compound of a selector: its classes, ids and tag. */
function lastCompound(sel) {
  let nodes = []
  for (const n of sel.nodes) { if (n.type === 'combinator') nodes = []; else nodes.push(n) }
  const all = []
  sel.walk((n) => { if (n.type === 'class' || n.type === 'id') all.push((n.type === 'class' ? '.' : '#') + n.value) })
  const pseudos = []
  sel.walkPseudos((n) => { pseudos.push(n.value) })
  return {
    all,
    keys: nodes.filter((n) => n.type === 'class' || n.type === 'id').map((n) => (n.type === 'class' ? '.' : '#') + n.value),
    pseudos,
    tag: nodes.find((n) => n.type === 'tag' && n.value !== '*')?.value ?? null,
  }
}

/** Selector pieces of a scoped rule: :global(X) -> X, :deep(X) -> descendant. Returns {selector, scopedAttr}. */
function scopedForm(text) {
  if (/:deep\(/.test(text)) return { text: text.replace(/(\S*?):deep\(([^)]*)\)/, (m, a, b) => `${a || ''}[data-v] ${b}`), attr: false }
  let t = text.replace(/:global\(([^)]*)\)/g, '$1')
  const lastIsGlobal = /:global\([^)]*\)\s*$/.test(text)
  return { text: t, attr: !lastIsGlobal }
}

function widthRange(media) {
  let lo = 0
  let hi = Infinity
  for (const m of media.matchAll(/\(\s*(min|max)-width\s*:\s*([\d.]+)px\s*\)/g)) {
    const v = Number(m[2])
    if (m[1] === 'min') lo = Math.max(lo, v); else hi = Math.min(hi, v)
  }
  return [lo, hi]
}

function mediaOverlap(a, b) {
  const [l1, h1] = widthRange(a)
  const [l2, h2] = widthRange(b)
  return Math.max(l1, l2) <= Math.min(h1, h2)
}

function family(prop) { return prop.replace(/^-(webkit|moz)-/, '') }
const LONGHANDS = { flex: ['flex-grow', 'flex-shrink', 'flex-basis'], gap: ['row-gap', 'column-gap'], inset: ['top', 'right', 'bottom', 'left'], 'place-items': ['align-items', 'justify-items'], 'place-content': ['align-content', 'justify-content'], overflow: ['overflow-x', 'overflow-y'] }
const NO_PREFIX = new Set(['flex', 'grid', 'place', 'align', 'justify', 'row', 'column', 'min', 'max', 'text', 'line', 'list'])
/** Same property, or a shorthand and one of its longhands (`margin` and `margin-left`, `flex` and `flex-basis`, but not `flex` and `flex-direction`). */
function sameProp(a, b) {
  a = family(a); b = family(b)
  if (a === b) return true
  if ((LONGHANDS[a] ?? []).includes(b) || (LONGHANDS[b] ?? []).includes(a)) return true
  const [short, long] = a.length < b.length ? [a, b] : [b, a]
  return !NO_PREFIX.has(short) && !LONGHANDS[short] && long.startsWith(short + '-')
}

export function collect(css, file, { layered, scoped, line0 = 1 }) {
  const rules = []
  const root = postcss.parse(css)
  root.walkRules((rule) => {
    const parents = []
    for (let p = rule.parent; p && p.type !== 'root'; p = p.parent) parents.push(p)
    if (parents.some((p) => p.type === 'atrule' && /keyframes|font-face|property/.test(p.name))) return
    const media = parents.filter((p) => p.type === 'atrule' && ['media', 'supports', 'container'].includes(p.name)).map((p) => `@${p.name} ${p.params}`).reverse().join(' ')
    const decls = []
    rule.each((d) => { if (d.type === 'decl' && !d.prop.startsWith('--')) decls.push({ prop: d.prop.toLowerCase(), value: d.value.replace(/\s+/g, ' ').trim().toLowerCase(), important: d.important === true }) })
    if (!decls.length) return
    selectorParser((sels) => {
      sels.each((sel) => {
        let source = sel.toString().trim()
        let extra = [0, 0, 0]
        let sp = sel
        if (scoped) {
          const f = scopedForm(source)
          sp = null
          selectorParser((x) => { sp = x.first }).processSync(f.text)
          if (f.attr) extra = [0, 1, 0]
        }
        rules.push({ file, line: (rule.source?.start?.line ?? 0) + line0 - 1, selector: source, spec: add(specificity(sp), extra), compound: lastCompound(sp), media, decls, layered })
      })
    }).processSync(rule.selector)
  })
  return rules
}

function walkFiles(dir, ext, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name)
    if (e.isDirectory()) { if (p !== join('src', 'plugins')) walkFiles(p, ext, out) } else if (p.endsWith(ext)) out.push(p)
  }
  return out
}

/** Every rule of the admin: layered (global CSS files), unlayered (scoped and global <style> of .vue files). */
export function loadRules() {
  const layered = []
  for (const f of readdirSync(LAYERED_DIR).filter((n) => n.endsWith('.css') && !SKIPPED_LAYERED.includes(n)).map((n) => join(LAYERED_DIR, n)).concat(LAYERED_FILES)) {
    layered.push(...collect(readFileSync(f, 'utf8'), f, { layered: true, scoped: false }))
  }
  const unlayered = []
  for (const f of walkFiles('src', '.vue')) {
    const { descriptor } = parseSfc(readFileSync(f, 'utf8'), { filename: f })
    for (const st of descriptor.styles) {
      if (st.src || (st.lang && st.lang !== 'css')) continue
      unlayered.push(...collect(st.content, f, { layered: false, scoped: !!st.scoped, line0: st.loc.start.line }).map((r) => ({ ...r, kind: st.scoped ? 'scoped' : 'global-sfc' })))
    }
  }
  return { layered, unlayered }
}

/**
 * The fix for a regression is a rule in the same .vue file that repeats the layered override: it sets the property, beats the rule that lost,
 * is true wherever the layered rule is (its last compound has the layered rule's classes, tag and pseudo-classes, it shares a class with the layered selector, its media range contains the layered rule's), and is not the rule that lost.
 * The search cannot judge the VALUE of the fix: the value is checked by the person who writes the fix.
 */
function isCovered(l, u, prop, unlayered) {
  const [l1, h1] = widthRange(l.media)
  return unlayered.some((f) => {
    if (f === u || f.file !== u.file) return false
    // the fix must beat the rule that lost; being outside any layer, it then beats the layered rule whatever its specificity
    if (cmp(f.spec, u.spec) < 0 || (cmp(f.spec, u.spec) === 0 && f.line <= u.line)) return false
    if (!f.decls.some((d) => sameProp(d.prop, prop.replace(/^!/, '').split('~')[0]))) return false
    const [l2, h2] = widthRange(f.media)
    if (l2 > l1 || h2 < h1) return false
    const sameSubject = l.compound.keys.every((k) => f.compound.keys.includes(k)) && (!l.compound.tag || l.compound.tag === f.compound.tag) && l.compound.pseudos.every((k) => f.compound.pseudos.includes(k))
    return sameSubject && (!l.compound.all.length || l.compound.all.some((k) => f.compound.all.includes(k)))
  })
}

/** Pairs where the layered rule used to win and now loses. One entry per (layered rule, unlayered rule, property). */
export function findConflicts(rules = loadRules()) {
  const { layered, unlayered } = rules
  const found = []
  for (const l of layered) {
    for (const u of unlayered) {
      const share = l.compound.keys.some((k) => u.compound.keys.includes(k)) || (!l.compound.keys.length && !u.compound.keys.length && l.compound.tag && l.compound.tag === u.compound.tag && l.compound.all.some((k) => u.compound.all.includes(k)))
      if (!share || !mediaOverlap(l.media, u.media)) continue
      const props = new Set()
      for (const ld of l.decls) for (const ud of u.decls) {
        if (!sameProp(ld.prop, ud.prop)) continue
        if (ld.prop === ud.prop && ld.value === ud.value) continue // the same value: whoever wins, the element looks the same (this is also what a fix repeating the override looks like)
        // before: !important beat normal, then specificity. After: a normal declaration outside layers beats a layered one; an important one in a layer beats an unlayered important one.
        let was
        let now
        if (ld.important !== ud.important) { was = now = ld.important ? 'layered' : 'unlayered' } else {
          was = cmp(l.spec, u.spec) > 0 ? 'layered' : (cmp(l.spec, u.spec) < 0 ? 'unlayered' : 'tie')
          now = ld.important ? 'layered' : 'unlayered'
        }
        if (was === 'layered' && now === 'unlayered') props.add(ld.prop + (ld.prop === ud.prop ? '' : '~' + ud.prop))
        if (was === 'unlayered' && now === 'layered') props.add('!' + ld.prop) // important on both sides, the order flipped the other way
      }
      for (const prop of [...props]) if (isCovered(l, u, prop, unlayered)) props.delete(prop)
      if (props.size) found.push({ id: key(l, u), props: [...props].sort(), layered: l, unlayered: u })
    }
  }
  return found
}

export const key = (l, u) => `${l.file}: ${l.media ? l.media + ' ' : ''}${l.selector}  <>  ${u.file}: ${u.media ? u.media + ' ' : ''}${u.selector}`
