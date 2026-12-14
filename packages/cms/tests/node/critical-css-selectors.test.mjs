import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assertPattern, crittrPattern, escapeSelectorPattern, prepareSelectors } from '../../node/critical-css.mjs';

test('escapes selector characters that crittr would treat as regex syntax', () => {
    assert.equal(escapeSelectorPattern('.a[b]'), '.a\\[b\\]');
    assert.equal(escapeSelectorPattern('[class^=icon-]'), '\\[class\\^=icon-\\]');
    assert.equal(escapeSelectorPattern('a:not(.b)'), 'a:not\\(.b\\)');
    assert.equal(escapeSelectorPattern('a|b?{1}$'), 'a\\|b\\?\\{1\\}\\$');
});

test('keeps hand-escaped pairs intact', () => {
    const entries = ['\\[class\\^=icon-\\]', '.shop-page \\[hidden\\]', '\\[class*=" icon-"\\]', '\\(\\.'];
    assert.deepEqual(prepareSelectors(entries, 'remove_selectors'), entries);
});

test('leaves wildcards and the characters crittr escapes to crittr', () => {
    assert.equal(escapeSelectorPattern('.icon-%:before'), '.icon-%:before');
    assert.equal(escapeSelectorPattern('.a > .b + .c ~ .d*'), '.a > .b + .c ~ .d*');
});

test('only doubles a trailing backslash if it is unpaired', () => {
    assert.equal(escapeSelectorPattern('a\\'), 'a\\\\');
    assert.equal(escapeSelectorPattern('a\\\\'), 'a\\\\');
});

test('keeps an empty entry empty', () => {
    assert.equal(escapeSelectorPattern(''), '');
});

test('names the offending entry and checks the escaped pattern, not the raw selector', () => {
    assert.throws(() => assertPattern('a[b', 'keep_selectors'), /keep_selectors entry "a\[b" is not a valid pattern:/);
    assert.throws(() => assertPattern('a[b', 'remove_selectors', 'a"b'), /remove_selectors entry "a\\"b" is not a valid pattern:/);
    assert.deepEqual(prepareSelectors(['a[b'], 'keep_selectors'), ['a\\[b']);
});

test('crittr patterns match literal selectors and expand the percent wildcard', () => {
    assert.ok(crittrPattern(escapeSelectorPattern('.k[data-state="o%"]')).test('.k[data-state="open"]'));
    assert.ok(crittrPattern(escapeSelectorPattern('.a:not(.b')).test('.a:not(.b'));
    assert.ok(crittrPattern(escapeSelectorPattern('\\[class\\^=icon-\\]')).test('[class^=icon-]'));
});
