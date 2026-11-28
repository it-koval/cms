#!/usr/bin/env node
// Measures the size of the built admin and compares it with the base: `make admin-size`.
//   Reads <dist>/.vite/manifest.json, gzips every file with zlib level 9 and sums the "first screen" of the cold `#/` route (SPEC-primevue.md, 2.6):
//   the entry from index.html, the chunk of src/start.js and the chunk of src/views/TodayView.vue, their static imports and their CSS.
//   i18n chunks and fonts are not part of it (they are dynamic imports and assets): they are counted on their own, as an info line with the growth over the base, no budget.
// Scenario A (no plugins): the first screen is within the budget over the base, and holds neither `tiptap`, nor the `uiKit` chunk, nor a chunk only `uiKit` reaches. Exit 1 otherwise.
// Both fail when admin/src/plugins/uiKit.js exists but the manifest has no `uiKit` entry: Rollup folded it into a static chunk.
// Scenario B (with a plugin): the first screen joined with `uiKit` and its static imports, a shared chunk counted once. Prints the size, exit 1 if `tiptap` got in.
// Options:
//   --dist=<dir>        the built admin (default: packages/cms/public/admin)
//   --baseline=<file>   the base (default: admin/build/bundle-baseline.json)
//   --uikit-source=<file>  the uiKit source whose presence demands a manifest entry (default: admin/src/plugins/uiKit.js)
//   --update-baseline   write the base from the current build instead of comparing
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '../..')
const KIB = 1024
/** Growth over the base that the first screen may have (gzip). Only Claude changes these numbers. */
export const BUDGET = { js: 100 * KIB, css: 30 * KIB }
/** The whole first screen together with uiKit and its static imports (scenario B, gzip JS), fixed at the acceptance of stage E8: 385 KiB measured, about 10% headroom. */
export const BUDGET_B_JS = 430 * KIB
const START_SRC = 'src/start.js'
const TODAY_SRC = 'src/views/TodayView.vue'

const isCss = (file) => file.endsWith('.css')
const isFont = (file) => /\.(woff2?|ttf|otf|eot)$/.test(file)

/** The manifest entry that stands for a chunk with this source path or, failing that, this chunk name. */
function findKeys(manifest, src, name) {
  const keys = Object.keys(manifest)
  const bySrc = keys.filter((k) => manifest[k].src === src || k === src)
  if (bySrc.length) return bySrc
  return keys.filter((k) => manifest[k].name === name && !isCss(manifest[k].file))
}

/** Keys of `roots` and everything they import statically. A key in `blocked` is not entered. */
export function staticClosure(manifest, roots, blocked = new Set()) {
  const seen = new Set()
  const walk = (key) => {
    if (seen.has(key) || blocked.has(key) || !manifest[key]) return
    seen.add(key)
    for (const next of manifest[key].imports ?? []) walk(next)
  }
  roots.forEach(walk)
  return seen
}

/** Files (JS and CSS) of a set of manifest keys, each once. */
function filesOf(manifest, keys) {
  const files = new Set()
  for (const key of keys) {
    files.add(manifest[key].file)
    for (const css of manifest[key].css ?? []) files.add(css)
  }
  return [...files].sort()
}

/** The chunks of the two scenarios and the violations of scenario A. */
export function analyze(manifest) {
  const entry = Object.keys(manifest).filter((k) => manifest[k].isEntry)
  const start = findKeys(manifest, START_SRC, 'start')
  const today = findKeys(manifest, TODAY_SRC, 'TodayView')
  const uiKit = findKeys(manifest, 'src/plugins/uiKit.js', 'uiKit')
  const roots = [...entry, ...start, ...today]

  const full = staticClosure(manifest, roots)
  const withoutUiKit = staticClosure(manifest, roots, new Set(uiKit))
  const viaUiKitOnly = [...full].filter((k) => !withoutUiKit.has(k))
  const tiptapOf = (keys) => [...keys].filter((k) => manifest[k].name === 'tiptap')

  const withPlugin = new Set([...full, ...staticClosure(manifest, uiKit)])
  const i18n = Object.keys(manifest).filter((k) => manifest[k].name?.startsWith('i18n-'))
  const fonts = new Set()
  for (const key of full) for (const asset of manifest[key].assets ?? []) if (isFont(asset)) fonts.add(asset)
  return {
    i18n: filesOf(manifest, i18n),
    fonts: [...fonts].sort(),
    missing: [['index.html', entry], [START_SRC, start], [TODAY_SRC, today]].filter(([, k]) => !k.length).map(([n]) => n),
    hasUiKit: uiKit.length > 0,
    first: filesOf(manifest, full),
    withPlugin: filesOf(manifest, withPlugin),
    tiptapA: tiptapOf(full),
    tiptapB: tiptapOf(withPlugin),
    viaUiKitOnly,
  }
}

/** Raw and gzip bytes of JS and CSS in a list of files of `dist`. */
export function measure(dist, files) {
  const out = { js: { raw: 0, gzip: 0 }, css: { raw: 0, gzip: 0 }, files: {} }
  for (const file of files) {
    const body = readFileSync(join(dist, file))
    const gzip = gzipSync(body, { level: 9 }).length
    const kind = isCss(file) ? 'css' : 'js'
    out[kind].raw += body.length
    out[kind].gzip += gzip
    out.files[file] = { raw: body.length, gzip }
  }
  return out
}

/** Total raw and gzip bytes of a list of files of `dist`, whatever their type. */
function total(dist, files) {
  const out = { raw: 0, gzip: 0, files: {} }
  for (const file of files) {
    const body = readFileSync(join(dist, file))
    const gzip = gzipSync(body, { level: 9 }).length
    out.raw += body.length
    out.gzip += gzip
    out.files[file] = { raw: body.length, gzip }
  }
  return out
}

const kib = (n) => `${(n / KIB).toFixed(1)} KiB`
const line = (label, m) => `${label}: JS ${m.js.raw} B (gzip ${m.js.gzip}), CSS ${m.css.raw} B (gzip ${m.css.gzip})`

/** Runs the check. Returns { code, lines }. */
export function run({ dist, baselinePath, update = false, uiKitSource = join(ROOT, 'admin/src/plugins/uiKit.js') }) {
  const manifestPath = join(dist, '.vite/manifest.json')
  if (!existsSync(manifestPath)) return { code: 1, lines: [`Нет ${manifestPath}: сначала make admin-build`] }
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  const a = analyze(manifest)
  if (a.missing.length) return { code: 1, lines: [`В манифесте нет записи: ${a.missing.join(', ')}`] }

  const first = measure(dist, a.first)
  const lines = [line('Первый экран', first)]
  const i18n = total(dist, a.i18n)
  const fonts = total(dist, a.fonts)
  const own = { i18n: { raw: i18n.raw, gzip: i18n.gzip, files: i18n.files }, fonts: { raw: fonts.raw, gzip: fonts.gzip, files: fonts.files } }

  if (update) {
    const base = { version: 1, firstScreen: { js: first.js, css: first.css }, files: first.files, ...own }
    writeFileSync(baselinePath, `${JSON.stringify(base, null, 2)}\n`)
    return { code: 0, lines: [...lines, `База записана: ${baselinePath}`] }
  }

  let code = 0
  if (!existsSync(baselinePath)) return { code: 1, lines: [...lines, `Нет базы ${baselinePath}: make admin-size с --update-baseline`] }
  const baseFile = JSON.parse(readFileSync(baselinePath, 'utf8'))
  const base = baseFile.firstScreen
  lines.push(line('База', base))

  for (const kind of ['js', 'css']) {
    const grew = first[kind].gzip - base[kind].gzip
    const ok = grew <= BUDGET[kind]
    lines.push(`(А) ${kind.toUpperCase()} gzip: ${grew >= 0 ? '+' : ''}${kib(grew)} к базе, бюджет ${kib(BUDGET[kind])}${ok ? '' : ': ПРЕВЫШЕН'}`)
    if (!ok) code = 1
  }
  if (a.tiptapA.length) { lines.push('(А) ОШИБКА: чанк tiptap попал в первый экран'); code = 1 }
  if (a.viaUiKitOnly.length) {
    lines.push(`(А) ОШИБКА: в первый экран попал uiKit или чанк, достижимый только через него: ${a.viaUiKitOnly.join(', ')}`)
    code = 1
  }

  const foldedUiKit = !a.hasUiKit && existsSync(uiKitSource)
  if (foldedUiKit) {
    lines.push(`(А) ОШИБКА: исходник ${uiKitSource} есть, а записи uiKit в манифесте нет: uiKit влит в статический чанк`)
    code = 1
  }

  if (foldedUiKit) {
    lines.push('(Б) ОШИБКА: uiKit не найден в манифесте, объединение не посчитано')
  } else if (!a.hasUiKit) {
    lines.push('(Б) нет uiKit')
  } else {
    const joined = measure(dist, a.withPlugin)
    lines.push(line('(Б) Первый экран с uiKit', joined))
    if (a.tiptapB.length) { lines.push('(Б) ОШИБКА: чанк tiptap попал в объединение'); code = 1 }
    if (joined.js.gzip > BUDGET_B_JS) { lines.push(`(Б) JS gzip ${kib(joined.js.gzip)}: ПРЕВЫШЕН порог ${kib(BUDGET_B_JS)}`); code = 1 }
  }

  for (const [label, key, now] of [['Чанки i18n-*', 'i18n', i18n], ['Шрифты', 'fonts', fonts]]) {
    const was = baseFile[key]
    const growth = was ? `, к базе ${now.gzip - was.gzip >= 0 ? '+' : ''}${kib(now.gzip - was.gzip)} gzip` : ', базы нет'
    lines.push(`${label} (отдельно, без бюджета): ${Object.keys(now.files).length} файл., ${now.raw} B (gzip ${now.gzip})${growth}`)
  }
  return { code, lines }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (name, fallback) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback
  const result = run({
    dist: resolve(arg('dist', join(ROOT, 'packages/cms/public/admin'))),
    baselinePath: resolve(arg('baseline', join(HERE, '../build/bundle-baseline.json'))),
    update: process.argv.includes('--update-baseline'),
    uiKitSource: resolve(arg('uikit-source', join(ROOT, 'admin/src/plugins/uiKit.js'))),
  })
  console.log(result.lines.join('\n'))
  process.exitCode = result.code
}
