import { describe, expect, it } from 'vitest'
import { analyze, animationNames, missingKeyframes, KNOWN_LIVE, load, NOT_CLASSES, parseCss, prune, stripComments, templateOnly, tokensDetail, usedClasses } from './dead-css.mjs'

const css = (text) => [{ file: 'a.css', css: text }]
const src = (text) => [{ file: 'A.vue', text }]

describe('dead-css: what counts as a use of a class', () => {
  it('class attributes and dotted selectors are strong, plain strings are weak', () => {
    const d = tokensDetail(templateOnly(`<template><div class="a b" :class="['c', { d: x }]" role="alert"><Icon name="e" size="s16" /></div></template>
      <script>const x = '.f .g'; const y = 'h'; document.querySelector('div.i')</script>`))
    expect([...d.strong].sort()).toEqual(['a', 'b', 'c', 'd', 'f', 'g', 'i', 'x'])
    expect(d.weak.has('s16')).toBe(true) // size="s16" is kept: Icon puts it into the class
    expect(d.weak.has('h')).toBe(true) // a plain string of the script (x = '.f .g' is code, it is not cut)
    expect(d.weak.has('alert')).toBe(false) // role="alert" is a static attribute of the template, not code
    expect(d.weak.has('e')).toBe(false) // name="e" likewise
  })

  it('a class inside a double-quoted attribute that holds a JS expression is found', () => {
    expect(tokensDetail(`<tr :row-class="(r) => (r.x ? 'rq-row new' : 'rq-row')">`).weak.has('rq-row')).toBe(true)
  })

  it('comments are not a use', () => {
    expect(stripComments('// .a here\nconst x = 1 // .b there\n/* .c */ <!-- .d -->')).not.toMatch(/\.[abcd]\b/)
  })
})

describe('dead-css: dead rules', () => {
  it('a rule whose class nobody uses is dead, a live one and a library one are not', () => {
    const r = analyze({ cssFiles: css('.dead{a:b}.live{a:b}.p-button.dead2{a:b}.p-x{a:b}.live .dead3{a:b}'), consumers: src('<i class="live">') })
    expect(r[0].deadRules.map((x) => x.selector)).toEqual(['.dead', '.p-button.dead2', '.live .dead3'])
  })

  it('a selector list is dead only when every selector is', () => {
    const r = analyze({ cssFiles: css('.dead,.live{a:b}.dead,.dead2{a:b}'), consumers: src('<i class="live">') })
    expect(r[0].deadRules.map((x) => x.selector)).toEqual(['.dead, .dead2'])
  })

  it('a class inside :not() does not make the rule need it', () => {
    const r = analyze({ cssFiles: css('.live:not(.dead){a:b}'), consumers: src('<i class="live">') })
    expect(r[0].deadRules).toEqual([])
  })

  it('a class that only appears as a plain string is reported as weak', () => {
    const r = analyze({ cssFiles: css('.only-str{a:b}'), consumers: src(`<script>const x = 'only-str'</script>`) })
    expect(r[0].deadRules[0].suspect).toEqual(['only-str'])
  })

  it('an @keyframes nobody names is dead', () => {
    const r = analyze({ cssFiles: css('@keyframes a{to{x:y}}@keyframes b{to{x:y}}.l{animation:b 1s}'), consumers: src('<i class="l">') })
    expect(r[0].deadKeyframes.map((k) => k.name)).toEqual(['a'])
  })

  it('the engine finds Tiptap classes as library classes', () => {
    const r = analyze({ cssFiles: css('.rt-ed .ProseMirror p{a:b}'), consumers: src('<i class="rt-ed">') })
    expect(r[0].deadRules).toEqual([])
  })
})

describe('dead-css: prune', () => {
  it('removes dead rules, dead selectors of a live list, unused keyframes and the media block left empty', () => {
    const out = prune('.dead{a:b}\n.live,.dead2{a:b}\n@media (max-width:1px){.dead3{a:b}}\n@keyframes k{to{a:b}}\n', usedClasses(src('<i class="live">'), [], []))
    expect(out.css).toBe('.live{a:b}\n')
    expect(out.removed).toEqual(['.dead', '.dead3', '@keyframes k'])
    expect(out.pruned).toEqual(['.dead2'])
  })

  it('keep wins over a missing use, drop wins over a found one', () => {
    expect(prune('.k{a:b}', usedClasses(src(''), ['k'], [])).removed).toEqual([])
    expect(prune('.d{a:b}', usedClasses(src('<i class="d">'), [], ['d'])).removed).toEqual(['.d'])
  })

  it('parseCss gives the line of every rule', () => {
    expect(parseCss('.a{a:b}\n.b{a:b}').rules.map((r) => r.line)).toEqual([1, 2])
  })
})

describe('the global stylesheets of the admin', () => {
  it('have no rule that needs a class nothing uses (run scripts/dead-css.mjs to see which)', () => {
    const dead = analyze(load()).flatMap((f) => f.deadRules.map((d) => `${f.file}:${d.line} ${d.selector}`))
    expect(dead).toEqual([])
  })

  it('a keyframe declared in one file and used in another (or in a scoped <style>) is live', () => {
    const files = [{ file: 'a.css', css: '@keyframes k{to{x:y}}' }, { file: 'b.css', css: '.l{animation:k var(--dur) var(--ease)}' }]
    expect(analyze({ cssFiles: files, consumers: src('<i class="l">') })[0].deadKeyframes).toEqual([])
    expect(analyze({ cssFiles: [files[0]], consumers: [], styleTexts: ['.x{animation:k 1s}'] })[0].deadKeyframes).toEqual([])
    expect(analyze({ cssFiles: [files[0]], consumers: [] })[0].deadKeyframes.map((k) => k.name)).toEqual(['k'])
  })

  it('animationNames reads names, not times, keywords or var()', () => {
    expect([...animationNames('.a{animation:spin .6s linear infinite}.b{animation-name:fade;animation:x var(--dur) var(--ease) 2 alternate}')].sort()).toEqual(['fade', 'spin', 'x'])
  })

  it('every animation name has a declared @keyframes (a removed keyframe breaks its user silently)', () => {
    const { cssFiles, styleTexts } = load()
    expect(missingKeyframes({ cssFiles, styleTexts })).toEqual([])
    expect(missingKeyframes({ cssFiles: [{ file: 'a.css', css: '.a{animation:gone 1s}' }], styleTexts: [] })).toEqual(['gone'])
  })

  it('have no unused @keyframes', () => {
    const dead = analyze(load()).flatMap((f) => f.deadKeyframes.map((k) => `${f.file}:${k.line} ${k.name}`))
    expect(dead).toEqual([])
  })

  it('keep no rule of the old primitives that stage 9 removed (SPEC 3.6)', () => {
    const text = load().cssFiles.map((f) => f.css).join('\n')
    for (const old of ['.alert', '.chip', '.modal', '.drawer', '.toast', '.scrim', '.pop', '.badge', '.seg', '.tabs', '.search', '.sw', '.sk', '.cnt', '.ibtn', 't-stack', '.ts-', 'nav-lock', 'ov-lock', '.sb-scrim', '.btn', '.sheet']) {
      expect(new RegExp(`(^|[\\s,>(+~])${old.replace('.', '\\.')}\\b(?![-_])`, 'm').test(text.replace(/\/\*[\s\S]*?\*\//g, '')), old).toBe(false)
    }
  })

  it('every hand-checked class in KNOWN_LIVE and NOT_CLASSES has a reason', () => {
    for (const reason of [...Object.values(KNOWN_LIVE), ...Object.values(NOT_CLASSES)]) expect(reason.length).toBeGreaterThan(5)
  })
})
