// Finds dead CSS in the admin (SPEC 3.6, stage 9): a class of a global stylesheet that no .vue/.js file of src (and no shell template) names as a class,
// a rule whose every selector needs such a class, and an @keyframes nobody refers to.
// Run in Docker: docker compose -f admin/compose.yaml -p itk-cms-admin run --rm --no-deps node node scripts/dead-css.mjs [--json | --uses name...]
// Classes of the libraries (p-*, pi-*, ProseMirror, ...) are not ours and are skipped. A class built from a template string (`ts-${x}`, 'ts-' + x) cannot be searched
// as a whole word: a dead-looking class that starts with such a prefix is printed as "dynamic?" and has to be checked by hand. "tests:" lists the dead classes a test names.
import { readFileSync, readdirSync, statSync, existsSync, writeFileSync } from 'node:fs'
import { join, relative, extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import postcss from 'postcss'
import selectorParser from 'postcss-selector-parser'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
export const GLOBAL_CSS_DIRS = ['src/styles']
export const GLOBAL_CSS_FILES = ['src/components/ui/readOnly.css']
// Markup outside src that names admin classes (the shell template): also a consumer.
export const EXTRA_CONSUMERS = ['index.html', '../packages/cms/templates/admin']

// p-*/pi-* belong to PrimeVue/PrimeIcons; ProseMirror*, selectedCell, tiptap* are put on the DOM by the Tiptap editor itself
// Classes that the code puts on an element through a plain string ({ class: 'ed-l' }, classList.add('hl'), a state function that returns 'warn'),
// found by hand when stage 9 was done. The search cannot tell such a string from an icon name, so they are listed here, each with the place that makes it live.
export const KNOWN_LIVE = {
  warn: 'FieldShell: :class="[\'budget\', state]", state comes from budgetState() in utils/fields.js',
  'ed-mode': 'PageEditor.vue: document.body.classList.add(\'ed-mode\')',
  hl: 'SchemaForm.vue, SettingsFormTab.vue: el.classList.add(\'hl\')',
  'itk-note': 'EditorTopBar.vue, PagesView.vue: menu item { class: \'itk-note\' }',
  'line-through': 'requests/workTag.js: class: \'wc-spam line-through\'',
  'ed-l': 'EditorTopBar.vue: TB_PT', 'ed-c': 'EditorTopBar.vue: TB_PT', 'ed-r': 'EditorTopBar.vue: TB_PT',
  'ed-pane': 'EditorTopBar.vue: SUB_PT', 'ed-sub-r': 'EditorTopBar.vue: SUB_PT',
  'itk-ed-sb-mask': 'EditorSidebar.vue: :pt mask class', 'itk-ed-sb-off': 'EditorSidebar.vue: :pt mask class',
  'itk-pg-row': 'EditorTopBar.vue: menu item class', 'itk-cur': 'EditorTopBar.vue: menu item class',
  'itk-danger': 'FolderTree.vue and others: menu item { class: \'itk-danger\' }',
  'fp-content': 'FullPreview.vue: :pt content class',
  's14': 'Icon.vue: :class="[\'ic\', size]", size="s14" at the call sites', s16: 'Icon.vue size prop, as s14', s20: 'Icon.vue size prop, as s14',
  'rt-btn': 'RichText.vue: PLAIN = { class: \'rt-btn\' }',
}
// A word that looks like a class to the search but is not one: a dotted i18n key (t('collections.search')), a direction (ie-h sw), an icon name, a selector list in code.
export const NOT_CLASSES = {
  btn: 'only TemplateCard `f.btn` (a field of data) matches; no markup has class="btn"',
  pop: 'only overlayStack.js names \'.pop\' in its list of overlay selectors; nothing renders a .pop',
  scrim: 'only overlayStack.js names \'.scrim\' in the same list; nothing renders a .scrim',
  sw: 'ImageEditorDialog `ie-h sw` is the south-west corner handle, not the old switch',
  search: 'matches the i18n key \'collections.search\' and the like; no markup has class="search"',
  badge: 'matches `import Badge from primevue/badge`, preset keys; no markup has class="badge"',
}

export const isLibrary = (c) => /^(p-|pi-|pi$|ProseMirror|selectedCell|tiptap)/.test(c)

function walkFiles(dir, exts, out = []) {
  if (!existsSync(dir)) return out
  if (!statSync(dir).isDirectory()) { out.push(dir); return out }
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'dist' || name === 'build') continue
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walkFiles(p, exts, out)
    else if (exts.includes(extname(p))) out.push(p)
  }
  return out
}

/** Source text without the <style> blocks of an SFC: a class named only in a stylesheet is not used. */
export function stripStyle(text) {
  return text.replace(/<style[\s\S]*?<\/style>/g, '')
}

/** Comments are not use: line comments, block comments and HTML comments are cut before the search. */
export function stripComments(text) {
  return text
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/(\s)\/\/\s.*$/gm, '$1')
}

/**
 * The words that can be a class name: the words of class / :class attribute values (so { alert: x } counts), and every whitespace-separated piece of a string literal
 * ('btn primary', '.alert', 'div.btn'). A bare identifier (a function, an import) is NOT a class: alert( or useToast do not count, and neither do the static attributes
 * that are not class names (role="alert", size="s16" is the exception below: it is kept, see KEEP_ATTR).
 */
export function tokensOf(text) {
  const { strong, weak } = tokensDetail(text)
  return new Set([...strong, ...weak])
}

/**
 * The template of an SFC without the static attributes that are not class names (role="alert", name="alert", type="button"): they are not code, a string in them is no class.
 * class*, pt* and size (Icon puts size="s16" into a class) stay. The <script> block is left as it is: `const x = 'a'` there is code.
 */
export function templateOnly(text) {
  return text.replace(/<script[\s\S]*?<\/script>|[^]+?(?=<script|$)/g, (part) => (part.startsWith('<script') ? part : part.replace(/(\s)(?![:@#]|v-)([\w-]+)\s*=\s*("[^"]*"|'[^']*')/g, (m, sp, name) => (/class|^pt|^size$/i.test(name) ? m : sp))))
}

/**
 * strong: the word sits in a class / :class / *-class / pt attribute or after a dot (".alert", "div.btn"): certainly meant as a class.
 * weak: the word is a whole string literal or a piece of one ('alert' may be an icon name or a role, 'sw' a direction): maybe a class, maybe not.
 */
export function tokensDetail(text) {
  const strong = new Set()
  const weak = new Set()
  for (const m of text.matchAll(/(?:^|\s):?(?:v-bind:)?[\w-]*class[\w-]*\s*=\s*("([^"]*)"|'([^']*)')/gi)) for (const w of (m[2] ?? m[3]).match(/[A-Za-z_][\w-]*/g) ?? []) strong.add(w)
  // every quote kind is scanned on its own, so 'rq-row' inside a "..." attribute value is found as well; an apostrophe in prose only adds a harmless false "used"
  for (const q of ['"', "'", '`']) {
    const re = new RegExp(`${q}((?:\\\\.|[^${q}\\\\\\n])*?)${q}`, 'g')
    for (const m of text.matchAll(re)) {
      for (const piece of m[1].split(/\s+/)) {
        const t = piece.replace(/^[.#'"`(]+/, '').replace(/[,;:)\]'"`]+$/, '')
        if (/^[A-Za-z_][\w-]*$/.test(t)) weak.add(t)
        for (const k of piece.matchAll(/\.([A-Za-z_][\w-]*)/g)) strong.add(k[1])
      }
    }
  }
  return { strong, weak }
}

/** Prefixes of class names built at run time: `ts-${x}`, 'ts-' + x. */
export function dynamicPrefixes(text) {
  const out = new Set()
  for (const m of text.matchAll(/([A-Za-z_][\w-]*-)\$\{/g)) out.add(m[1])
  for (const m of text.matchAll(/['"`]([A-Za-z_][\w-]*-)['"`]\s*\+/g)) out.add(m[1])
  return out
}

/** Rules of a stylesheet: [{ selectors: [{ text, classes }], line }] and the @keyframes that no animation names. */
export function parseCss(css) {
  const root = postcss.parse(css)
  const rules = []
  const keyframes = []
  const usedAnimations = new Set()
  root.walkAtRules(/keyframes$/, (a) => keyframes.push({ name: a.params, line: a.source?.start.line }))
  root.walkDecls(/^(animation|animation-name)$/, (d) => { for (const t of d.value.match(/[A-Za-z_][\w-]*/g) ?? []) usedAnimations.add(t) })
  root.walkRules((rule) => {
    if (rule.parent?.type === 'atrule' && /keyframes$/.test(rule.parent.name)) return
    const selectors = rule.selectors.map((text) => {
      const classes = []
      try {
        selectorParser((sel) => {
          // classes inside :not() / :where() do not make a selector need the class
          sel.walkClasses((c) => {
            let p = c.parent
            let negated = false
            while (p) { if (p.type === 'pseudo' && [':not', ':where'].includes(p.value)) negated = true; p = p.parent }
            if (!negated) classes.push(c.value)
          })
        }).processSync(text)
      } catch { /* a selector the parser does not know: no classes, never dead */ }
      return { text, classes }
    })
    rules.push({ selectors, line: rule.source?.start.line })
  })
  return { rules, keyframes, usedAnimations }
}

/** Classes used only as a plain string somewhere (never in a class attribute or a dotted selector): each with the files, for a check by hand. */
export function suspects(consumers) {
  const strong = new Set()
  const weak = new Map()
  for (const { file, text } of consumers) {
    const d = tokensDetail(text)
    d.strong.forEach((t) => strong.add(t))
    d.weak.forEach((t) => weak.set(t, [...(weak.get(t) ?? []), file]))
  }
  for (const t of strong) weak.delete(t)
  return weak
}

const ANIM_PROPS = /^(animation|animation-name)$/
const CSS_WORDS = new Set(['none', 'infinite', 'alternate', 'alternate-reverse', 'reverse', 'normal', 'forwards', 'backwards', 'both', 'running', 'paused', 'ease', 'ease-in', 'ease-out', 'ease-in-out', 'linear', 'step-start', 'step-end', 'initial', 'inherit', 'unset', 'revert'])

/** Names an `animation` / `animation-name` declaration refers to, over any CSS text (a global file or the <style> of an SFC). Time values, var(...) and the keywords of the shorthand are not names. */
export function animationNames(css) {
  const out = new Set()
  let root
  try { root = postcss.parse(css) } catch { return out }
  root.walkDecls(ANIM_PROPS, (d) => {
    const v = d.value.replace(/var\([^)]*\)|cubic-bezier\([^)]*\)|steps\([^)]*\)|[-+]?[\d.]+(?:ms|s)?(?![\w-])/g, ' ')
    for (const t of v.match(/-?[A-Za-z_][\w-]*/g) ?? []) if (!CSS_WORDS.has(t) && !/^\d/.test(t)) out.add(t)
  })
  return out
}

/** Names of @keyframes declared in any CSS text. */
export function keyframeNames(css) {
  const out = new Set()
  let root
  try { root = postcss.parse(css) } catch { return out }
  root.walkAtRules(/keyframes$/, (a) => out.add(a.params))
  return out
}

/** The <style> blocks of an SFC, joined. */
export function styleBlocks(text) {
  return [...text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n')
}

/** Every animation name that has no @keyframes anywhere (global CSS or a <style> of a .vue): [{ name }] */
export function missingKeyframes({ cssFiles, styleTexts = [] }) {
  const all = [...cssFiles.map((f) => f.css), ...styleTexts]
  const declared = new Set(all.flatMap((c) => [...keyframeNames(c)]))
  const used = new Set(all.flatMap((c) => [...animationNames(c)]))
  return [...used].filter((n) => !declared.has(n))
}

export function analyze({ cssFiles, consumers, tests = [], styleTexts = [] }) {
  // a keyframe is live when ANY stylesheet (global file or scoped <style>) names it: it is declared in one file and used in another (@keyframes tin: base.css, .savebar in views.css)
  const usedAnimAll = new Set([...cssFiles.flatMap((f) => [...animationNames(f.css)]), ...styleTexts.flatMap((c) => [...animationNames(c)])])
  const weakOnly = suspects(consumers)
  const used = usedClasses(consumers)
  const prefixes = new Set()
  for (const { text } of consumers) for (const p of dynamicPrefixes(text)) prefixes.add(p)
  const testTokens = new Set()
  for (const { text } of tests) for (const t of tokensOf(text)) testTokens.add(t)
  return cssFiles.map(({ file, css }) => {
    const { rules, keyframes } = parseCss(css)
    const deadRules = []
    for (const r of rules) {
      const dead = r.selectors.map((s) => s.classes.filter((c) => !isLibrary(c) && !used.has(c)))
      if (!r.selectors.length || !dead.every((d) => d.length > 0)) continue
      const classes = [...new Set(dead.flat())]
      deadRules.push({
        line: r.line,
        selector: r.selectors.map((s) => s.text).join(', '),
        classes,
        dynamic: classes.filter((c) => [...prefixes].some((p) => c.startsWith(p))),
        inTests: classes.filter((c) => testTokens.has(c)),
        suspect: classes.filter((c) => weakOnly.has(c)),
      })
    }
    return { file, deadRules, deadKeyframes: keyframes.filter((k) => !usedAnimAll.has(k.name)) }
  })
}

/** The class names the consumers certainly use (strong, see tokensDetail) plus `keep` (checked by hand: only plain strings) minus `drop` (checked by hand: the dotted word is not a class, e.g. an i18n key 'a.search'). */
export function usedClasses(consumers, keep = Object.keys(KNOWN_LIVE), drop = Object.keys(NOT_CLASSES)) {
  const used = new Set(keep)
  for (const { text } of consumers) for (const t of tokensDetail(text).strong) used.add(t)
  for (const d of drop) used.delete(d)
  return used
}

/**
 * Removes the dead rules (every selector needs a dead class) and the dead selectors of a list that also has live ones, then the @media/@layer blocks left empty.
 * Returns { css, removed: [selector text], pruned: [selector text] }.
 */
export function prune(css, used, usedAnimExtra = new Set()) {
  const root = postcss.parse(css)
  const removed = []
  const pruned = []
  const deadSel = (s) => s.classes.some((c) => !isLibrary(c) && !used.has(c))
  const { rules } = parseCss(css)
  const byLine = new Map(rules.map((r) => [r.line, r]))
  root.walkRules((rule) => {
    if (rule.parent?.type === 'atrule' && /keyframes$/.test(rule.parent.name)) return
    const r = byLine.get(rule.source?.start.line)
    if (!r || r.selectors.length !== rule.selectors.length) return
    const flags = r.selectors.map(deadSel)
    if (flags.every(Boolean)) { removed.push(rule.selector); rule.remove() }
    else if (flags.some(Boolean)) { pruned.push(r.selectors.filter((_, i) => flags[i]).map((x) => x.text).join(', ')); rule.selectors = r.selectors.filter((_, i) => !flags[i]).map((x) => x.text) }
  })
  const usedAnim = new Set([...animationNames(css), ...usedAnimExtra])
  root.walkAtRules(/keyframes$/, (a) => { if (!usedAnim.has(a.params)) { removed.push(`@keyframes ${a.params}`); a.remove() } })
  let again = true
  while (again) {
    again = false
    root.walkAtRules((a) => { if (['media', 'layer', 'supports'].includes(a.name) && a.nodes && a.nodes.every((n) => n.type === 'comment') ) { a.remove(); again = true } })
  }
  return { css: root.toString(), removed, pruned }
}

export function load(root = ROOT) {
  const cssPaths = [...GLOBAL_CSS_DIRS.flatMap((d) => walkFiles(join(root, d), ['.css'])), ...GLOBAL_CSS_FILES.map((f) => join(root, f))]
  const cssFiles = cssPaths.map((p) => ({ file: relative(root, p), css: readFileSync(p, 'utf8') }))
  const src = walkFiles(join(root, 'src'), ['.vue', '.js', '.mjs'])
  const isTest = (p) => /\.test\.m?js$/.test(p) || p.includes(join(root, 'src/test'))
  const read = (p) => stripComments(p.endsWith('.vue') ? templateOnly(stripStyle(readFileSync(p, 'utf8'))) : readFileSync(p, 'utf8'))
  const consumers = [
    ...src.filter((p) => !isTest(p)).map((p) => ({ file: relative(root, p), text: read(p) })),
    ...EXTRA_CONSUMERS.flatMap((e) => walkFiles(join(root, e), ['.html', '.twig'])).map((p) => ({ file: relative(root, p), text: readFileSync(p, 'utf8') })),
  ]
  const tests = src.filter(isTest).map((p) => ({ file: relative(root, p), text: read(p) }))
  const styleTexts = src.filter((p) => p.endsWith('.vue')).map((p) => styleBlocks(readFileSync(p, 'utf8')))
  return { cssFiles, consumers, tests, styleTexts }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const usesAt = process.argv.indexOf('--uses')
  if (usesAt > 0) {
    const { consumers, tests } = load()
    for (const name of process.argv.slice(usesAt + 1)) {
      const hit = (list) => list.filter((f) => tokensOf(f.text).has(name)).map((f) => f.file)
      console.log(`${name}: src ${JSON.stringify(hit(consumers))} tests ${JSON.stringify(hit(tests))}`)
    }
  } else if (process.argv.includes('--apply')) {
    const { cssFiles, consumers, styleTexts } = load()
    const keepAt = process.argv.indexOf('--keep')
    const keep = [...Object.keys(KNOWN_LIVE), ...(keepAt > 0 ? process.argv[keepAt + 1].split(',') : [])]
    const dropAt = process.argv.indexOf('--drop')
    const drop = [...Object.keys(NOT_CLASSES), ...(dropAt > 0 ? process.argv[dropAt + 1].split(',') : [])]
    const used = usedClasses(consumers, keep, drop)
    for (const { file, css } of cssFiles) {
      const out = prune(css, used, new Set([...cssFiles.flatMap((f) => [...animationNames(f.css)]), ...styleTexts.flatMap((c) => [...animationNames(c)])]))
      if (out.removed.length + out.pruned.length) writeFileSync(join(ROOT, file), out.css)
      console.log(`${file}: removed ${out.removed.length} rules, pruned ${out.pruned.length} selectors`)
      for (const p of out.pruned) console.log(`  pruned: ${p}`)
    }
  } else {
    const report = analyze(load())
    if (process.argv.includes('--json')) console.log(JSON.stringify(report, null, 1))
    else {
      let total = 0
      for (const r of report) {
        total += r.deadRules.length + r.deadKeyframes.length
        console.log(`\n${r.file}: ${r.deadRules.length} dead rules, ${r.deadKeyframes.length} dead keyframes`)
        for (const d of r.deadRules) console.log(`  :${d.line} ${d.selector.slice(0, 110)}  [${d.classes.join(' ')}]${d.dynamic.length ? ' dynamic?' : ''}${d.suspect.length ? ' WEAK:' + d.suspect.join(',') : ''}${d.inTests.length ? ' tests:' + d.inTests.join(',') : ''}`)
        for (const k of r.deadKeyframes) console.log(`  :${k.line} @keyframes ${k.name}`)
      }
      console.log(`\ntotal ${total}`)
    }
  }
}
