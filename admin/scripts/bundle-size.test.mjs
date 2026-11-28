import { randomBytes } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { analyze, BUDGET, BUDGET_B_JS, run } from './bundle-size.mjs'

const dirs = []
afterEach(() => { while (dirs.length) rmSync(dirs.pop(), { recursive: true, force: true }) })

/** Random bytes do not compress, so the gzip size is about the byte count asked for. */
const noise = (n) => randomBytes(n)

/** A dist folder: the manifest plus a file per entry (`sizes` maps a file to its byte count, default 100). */
function makeDist(manifest, sizes = {}) {
  const dist = mkdtempSync(join(tmpdir(), 'bundle-size-'))
  dirs.push(dist)
  mkdirSync(join(dist, '.vite'), { recursive: true })
  mkdirSync(join(dist, 'assets'), { recursive: true })
  writeFileSync(join(dist, '.vite/manifest.json'), JSON.stringify(manifest))
  const files = new Set()
  for (const e of Object.values(manifest)) { files.add(e.file); (e.css ?? []).forEach((c) => files.add(c)); (e.assets ?? []).forEach((c) => files.add(c)) }
  for (const f of files) writeFileSync(join(dist, f), noise(sizes[f] ?? 100))
  return dist
}

const base = () => ({
  'index.html': { file: 'assets/index.js', name: 'index', src: 'index.html', isEntry: true, css: ['assets/index.css'], dynamicImports: ['_start.js', '_i18n-en.js'] },
  '_i18n-en.js': { file: 'assets/i18n-en.js', name: 'i18n-en', isDynamicEntry: true },
  '_start.js': { file: 'assets/start.js', name: 'start', src: 'src/start.js', isDynamicEntry: true, imports: ['_vue.js', 'index.html'], dynamicImports: ['src/views/TodayView.vue', 'src/views/PagesView.vue', '_tiptap.js'] },
  '_vue.js': { file: 'assets/vue.js', name: 'vue' },
  '_tiptap.js': { file: 'assets/tiptap.js', name: 'tiptap', imports: ['_vue.js'] },
  'src/views/TodayView.vue': { file: 'assets/today.js', name: 'TodayView', src: 'src/views/TodayView.vue', isDynamicEntry: true, imports: ['_start.js', '_vue.js'], css: ['assets/today.css'] },
  'src/views/PagesView.vue': { file: 'assets/pages.js', name: 'PagesView', src: 'src/views/PagesView.vue', isDynamicEntry: true, imports: ['_start.js'], css: ['assets/pages.css'] },
})

const withUiKit = (patch = {}) => ({
  ...base(),
  '_uiKit.js': { file: 'assets/uikit.js', name: 'uiKit', src: 'src/plugins/uiKit.js', isDynamicEntry: true, imports: ['_vue.js', '_kitonly.js', '_shared.js'] },
  '_kitonly.js': { file: 'assets/kitonly.js', name: 'kitonly', imports: ['_vue.js'] },
  '_shared.js': { file: 'assets/shared.js', name: 'shared' },
  ...patch,
})

const NO_UIKIT_SOURCE = join(tmpdir(), 'no-such-uikit-source.js')

const baselineFor = (dist) => {
  const baselinePath = join(dist, 'baseline.json')
  expect(run({ dist, baselinePath, update: true, uiKitSource: NO_UIKIT_SOURCE }).code).toBe(0)
  return baselinePath
}

describe('first screen', () => {
  it('holds the entry, start, TodayView, their static imports and CSS, and not i18n, other screens or tiptap', () => {
    const a = analyze(base())
    expect(a.first).toEqual(['assets/index.css', 'assets/index.js', 'assets/start.js', 'assets/today.css', 'assets/today.js', 'assets/vue.js'])
    expect(a.tiptapA).toEqual([])
    expect(a.hasUiKit).toBe(false)
  })

  it('reports a manifest without the start chunk', () => {
    const m = base()
    delete m['_start.js']
    expect(analyze(m).missing).toEqual([expect.stringContaining('start')])
  })
})

describe('scenario A', () => {
  it('passes on the base itself and prints the base', () => {
    const dist = makeDist(base())
    const result = run({ dist, baselinePath: baselineFor(dist), uiKitSource: NO_UIKIT_SOURCE })
    expect(result.code).toBe(0)
    expect(result.lines.join('\n')).toContain('(Б) нет uiKit')
  })

  it('fails when the gzip JS grows over the budget', () => {
    const dist = makeDist(base())
    const baselinePath = baselineFor(dist)
    writeFileSync(join(dist, 'assets/today.js'), noise(BUDGET.js + 5000))
    const result = run({ dist, baselinePath, uiKitSource: NO_UIKIT_SOURCE })
    expect(result.code).toBe(1)
    expect(result.lines.join('\n')).toContain('ПРЕВЫШЕН')
  })

  it('fails when the gzip CSS grows over the budget', () => {
    const dist = makeDist(base())
    const baselinePath = baselineFor(dist)
    writeFileSync(join(dist, 'assets/today.css'), noise(BUDGET.css + 5000))
    expect(run({ dist, baselinePath, uiKitSource: NO_UIKIT_SOURCE }).code).toBe(1)
  })

  it('passes at growth inside the budget', () => {
    const dist = makeDist(base())
    const baselinePath = baselineFor(dist)
    writeFileSync(join(dist, 'assets/today.js'), noise(BUDGET.js - 5000))
    expect(run({ dist, baselinePath, uiKitSource: NO_UIKIT_SOURCE }).code).toBe(0)
  })

  it('fails when tiptap is a static import of the first screen', () => {
    const m = base()
    m['src/views/TodayView.vue'].imports.push('_tiptap.js')
    const dist = makeDist(m)
    const result = run({ dist, baselinePath: baselineFor(dist), uiKitSource: NO_UIKIT_SOURCE })
    expect(result.code).toBe(1)
    expect(result.lines.join('\n')).toContain('tiptap')
  })

  it('fails when start statically imports uiKit, and names the chunk only uiKit reaches', () => {
    const m = withUiKit()
    m['_start.js'].imports.push('_uiKit.js')
    const dist = makeDist(m)
    const result = run({ dist, baselinePath: baselineFor(dist), uiKitSource: NO_UIKIT_SOURCE })
    expect(result.code).toBe(1)
    const text = result.lines.join('\n')
    expect(text).toContain('_uiKit.js')
    expect(text).toContain('_kitonly.js')
    expect(text).toContain('_shared.js')
  })

  it('lets uiKit share a chunk with the first screen when uiKit itself is not imported statically', () => {
    const m = withUiKit()
    m['src/views/TodayView.vue'].imports.push('_shared.js')
    const dist = makeDist(m)
    expect(run({ dist, baselinePath: baselineFor(dist), uiKitSource: NO_UIKIT_SOURCE }).code).toBe(0)
  })
})

describe('scenario B', () => {
  it('counts a chunk shared by the first screen and uiKit once', () => {
    const dist = makeDist(withUiKit())
    const result = run({ dist, baselinePath: baselineFor(dist), uiKitSource: NO_UIKIT_SOURCE })
    expect(result.code).toBe(0)
    const a = analyze(withUiKit())
    expect(a.withPlugin.filter((f) => f === 'assets/vue.js')).toHaveLength(1)
    expect(a.withPlugin).toEqual(expect.arrayContaining(['assets/uikit.js', 'assets/kitonly.js', 'assets/shared.js']))
    expect(result.lines.join('\n')).toContain('(Б) Первый экран с uiKit')
  })

  it('fails when uiKit pulls tiptap in', () => {
    const m = withUiKit()
    m['_uiKit.js'].imports.push('_tiptap.js')
    const dist = makeDist(m)
    const result = run({ dist, baselinePath: baselineFor(dist), uiKitSource: NO_UIKIT_SOURCE })
    expect(result.code).toBe(1)
    expect(result.lines.join('\n')).toContain('(Б) ОШИБКА')
  })

  it('fails when the first screen with uiKit grows over its own threshold, and passes just under it', () => {
    const over = makeDist(withUiKit(), { 'assets/kitonly.js': BUDGET_B_JS + 1024 })
    const failed = run({ dist: over, baselinePath: baselineFor(over), uiKitSource: NO_UIKIT_SOURCE })
    expect(failed.code).toBe(1)
    expect(failed.lines.join('\n')).toContain('ПРЕВЫШЕН порог')
    const under = makeDist(withUiKit(), { 'assets/kitonly.js': BUDGET_B_JS - 8 * 1024 })
    expect(run({ dist: under, baselinePath: baselineFor(under), uiKitSource: NO_UIKIT_SOURCE }).code).toBe(0)
  })
})

describe('uiKit folded into a static chunk', () => {
  it('fails in A and B when the uiKit source exists but the manifest has no uiKit entry', () => {
    const dist = makeDist(base())
    const baselinePath = baselineFor(dist)
    const uiKitSource = join(dist, 'uiKit.js')
    writeFileSync(uiKitSource, '')
    const result = run({ dist, baselinePath, uiKitSource })
    expect(result.code).toBe(1)
    const text = result.lines.join('\n')
    expect(text).toContain('(А) ОШИБКА')
    expect(text).toContain('uiKit влит')
    expect(text).not.toContain('нет uiKit')
  })

  it('keeps passing without the source file and without the entry (before the uiKit stage)', () => {
    const dist = makeDist(base())
    const result = run({ dist, baselinePath: baselineFor(dist), uiKitSource: NO_UIKIT_SOURCE })
    expect(result.code).toBe(0)
    expect(result.lines.join('\n')).toContain('(Б) нет uiKit')
  })

  it('passes when the source exists and the manifest has the uiKit entry', () => {
    const dist = makeDist(withUiKit())
    const baselinePath = baselineFor(dist)
    const uiKitSource = join(dist, 'uiKit.js')
    writeFileSync(uiKitSource, '')
    expect(run({ dist, baselinePath, uiKitSource }).code).toBe(0)
  })
})

describe('i18n chunks and fonts', () => {
  const withFonts = () => {
    const m = base()
    m['index.html'].assets = ['assets/font-a.woff2', 'assets/logo.svg']
    m['_i18n-ru.js'] = { file: 'assets/i18n-ru.js', name: 'i18n-ru', isDynamicEntry: true }
    return m
  }
  const textOf = (r) => r.lines.join('\n')

  it('prints them on their own, outside the first screen', () => {
    const m = withFonts()
    const a = analyze(m)
    expect(a.i18n).toEqual(['assets/i18n-en.js', 'assets/i18n-ru.js'])
    expect(a.fonts).toEqual(['assets/font-a.woff2'])
    expect(a.first).not.toEqual(expect.arrayContaining(['assets/i18n-en.js']))
    expect(a.first).not.toEqual(expect.arrayContaining(['assets/font-a.woff2']))
    const dist = makeDist(m)
    writeFileSync(join(dist, 'assets/font-a.woff2'), noise(300))
    const result = run({ dist, baselinePath: baselineFor(dist), uiKitSource: NO_UIKIT_SOURCE })
    expect(result.code).toBe(0)
    expect(textOf(result)).toContain('Чанки i18n-* (отдельно, без бюджета): 2 файл., 200 B')
    expect(textOf(result)).toContain('Шрифты (отдельно, без бюджета): 1 файл., 300 B')
    expect(textOf(result)).toContain('Первый экран: JS 400 B')
  })

  it('prints their growth over the base and never fails on it', () => {
    const dist = makeDist(withFonts())
    const baselinePath = baselineFor(dist)
    writeFileSync(join(dist, 'assets/i18n-ru.js'), noise(BUDGET.js * 3))
    writeFileSync(join(dist, 'assets/font-a.woff2'), noise(BUDGET.js * 3))
    const result = run({ dist, baselinePath, uiKitSource: NO_UIKIT_SOURCE })
    expect(result.code).toBe(0)
    expect(textOf(result)).toMatch(/Чанки i18n-\* .*к базе \+\d+\.\d KiB gzip/)
    expect(textOf(result)).toMatch(/Шрифты .*к базе \+\d+\.\d KiB gzip/)
  })

  it('writes them to the baseline', () => {
    const dist = makeDist(withFonts())
    const saved = JSON.parse(readFileSync(baselineFor(dist), 'utf8'))
    expect(Object.keys(saved.i18n.files)).toEqual(['assets/i18n-en.js', 'assets/i18n-ru.js'])
    expect(Object.keys(saved.fonts.files)).toEqual(['assets/font-a.woff2'])
    expect(saved.firstScreen.js.raw).toBe(400)
  })
})

describe('inputs', () => {
  it('fails clearly without a manifest or a baseline', () => {
    expect(run({ dist: join(tmpdir(), 'no-such-dist'), baselinePath: 'x' }).code).toBe(1)
    const dist = makeDist(base())
    expect(run({ dist, baselinePath: join(dist, 'none.json') }).code).toBe(1)
  })
})
