<?php

declare(strict_types=1);

namespace Itk\Cms\Tests\Core;

use Itk\Cms\CriticalCss\Model\RuleSelectors;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\TestCase;

/**
 * Селекторы разворачиваются только внутри :where(), а обход CSS сохраняет текст остальных правил и незавершённый хвост.
 *
 * @internal
 */
final class RuleSelectorsTest extends TestCase
{
    #[Test]
    #[DataProvider('whereExpansions')]
    public function expandWhereUnfoldsOnlyWhereAndKeepsTheWrapper(string $input, string $expected): void
    {
        self::assertSame($expected, RuleSelectors::expandWhere($input));
    }

    /** @return iterable<string, array{string, string}> */
    public static function whereExpansions(): iterable
    {
        yield 'wrapper and surrounding selector' => ['.x :where(a, b) .y', '.x :where(a) .y, .x :where(b) .y'];
        yield 'top-level list' => [':where(a,b), c', ':where(a), :where(b), c'];
        yield 'cartesian product' => [
            ':where(a,b) :where(c,d)',
            ':where(a) :where(c), :where(a) :where(d), :where(b) :where(c), :where(b) :where(d)',
        ];
        yield 'nested where' => [':where(:where(a,b), c)', ':where(:where(a)), :where(:where(b)), :where(c)'];
        yield 'not remains intact' => [':not(a,b) :where(c,d)', ':not(a,b) :where(c), :not(a,b) :where(d)'];
        yield 'quoted comma nearby' => ['[data-x="a,b"] :where(c, d)', '[data-x="a,b"] :where(c), [data-x="a,b"] :where(d)'];
        yield 'case-insensitive function' => [':WHERE(a,b)', ':where(a), :where(b)'];
        yield 'duplicates are removed when expanding' => [':where(a,a,b), :where(a)', ':where(a), :where(b)'];
        yield 'nested is remains intact' => [':where(:is(a,b), c)', ':where(:is(a,b)), :where(c)'];
        yield 'escaped comma is not an alternative' => [':where(.a\,b,c)', ':where(.a\,b), :where(c)'];
    }

    #[Test]
    #[DataProvider('unchangedSelectors')]
    public function expandWhereLeavesEverythingElseByteForByte(string $input): void
    {
        self::assertSame($input, RuleSelectors::expandWhere($input));
    }

    /** @return iterable<string, array{string}> */
    public static function unchangedSelectors(): iterable
    {
        yield 'plain list' => ['.a, .b'];
        yield 'single alternative' => [':where(a) b'];
        yield 'is' => [':is(a, b)'];
        yield 'has' => ['a:has(b,c)'];
        yield 'escaped colon' => ['.a\:where(b,c)'];
        yield 'unclosed function' => [':where(a, b'];
        yield 'empty middle alternative' => [':where(a,,b)'];
        yield 'too many variants' => [':where(.a,.b,.c,.d,.e,.f) :where(.a,.b,.c,.d,.e,.f)'];
        yield 'where inside is' => [':is(:where(a,b),c)'];
        yield 'where inside not' => [':not(:where(a,b))'];
        yield 'where inside has' => [':has(:where(a,b))'];
        yield 'where inside attribute string' => ['[title=":where(a,b)"]'];
        yield 'empty first alternative' => [':where(,a)'];
        yield 'empty last alternative' => [':where(a, )'];
        yield 'nested empty alternative' => [':where(:where(a,,b),c)'];
        yield 'unmodified whitespace' => [" \t.a ,\n .b  "];
        yield 'empty list' => [''];
    }

    #[Test]
    public function expandWhereStopsAtThirtyTwoVariants(): void
    {
        $input = ':where(.a,.b,.c,.d) :where(.a,.b,.c,.d) :where(.a,.b)';
        $expanded = RuleSelectors::expandWhere($input);

        self::assertNotSame($input, $expanded);
        self::assertSame(31, \substr_count($expanded, ','));
        self::assertStringStartsWith(':where(.a) :where(.a) :where(.a), ', $expanded);
        self::assertStringEndsWith(':where(.d) :where(.d) :where(.b)', $expanded);
    }

    #[Test]
    public function expandWhereIsIdempotent(): void
    {
        $expanded = RuleSelectors::expandWhere('[data-x="a,b"] :where(:where(a,b), c) :where(d,e), .plain');

        self::assertSame($expanded, RuleSelectors::expandWhere($expanded));
    }

    #[Test]
    public function hasBracketCommaSeesCommasInsideBracketsAndQuotes(): void
    {
        foreach (['a:is(b, c)', 'a:not(.b,.c)', 'a:has(b,c)', '[data-x="a,b"]', "a[title='x,y']", ':where(a,,b)'] as $selector) {
            self::assertTrue(RuleSelectors::hasBracketComma($selector), $selector);
        }
        foreach (['a, b', 'a:is(b)', 'a:where(b)', '.a\,b', '[data-x="a\,b"]', ''] as $selector) {
            self::assertFalse(RuleSelectors::hasBracketComma($selector), $selector);
        }
    }

    #[Test]
    public function mapRewritesRulesInsideMediaAndSkipsOtherAtRules(): void
    {
        $css = '@media (min-width:1px){.a, .b{x:1}}@keyframes k{0%,50%{y:1}}@font-face{font-family:A}';

        self::assertSame(
            '@media (min-width:1px){.A, .B{x:1}}@keyframes k{0%,50%{y:1}}@font-face{font-family:A}',
            RuleSelectors::map($css, static fn (string $selector): string => \strtoupper($selector)),
        );
    }

    #[Test]
    public function mapRewritesEverySupportedGroupAndLeavesOpaqueBlocksAlone(): void
    {
        $css = '@charset "UTF-8";@supports (display:grid){@layer base{@container (width > 1px){.a{x:1}}}}'
            . '@page{.b{x:2}}@-webkit-keyframes k{from{x:1}}';

        self::assertSame(
            '@charset "UTF-8";@supports (display:grid){@layer base{@container (width > 1px){.A{x:1}}}}'
                . '@page{.b{x:2}}@-webkit-keyframes k{from{x:1}}',
            RuleSelectors::map($css, static fn (string $selector): string => \strtoupper($selector)),
        );
    }

    #[Test]
    public function mapKeepsWhitespaceStringsAndBracesInStrings(): void
    {
        $css = '.a::after{content:"}{;"}  .b[title="}"]{x:1}';

        self::assertSame($css, RuleSelectors::map($css, static fn (string $selector): string => $selector));
        self::assertSame(
            " \t.A \n {x:1}\n .B\t{x:2}  ",
            RuleSelectors::map(" \t.a \n {x:1}\n .b\t{x:2}  ", static fn (string $selector): string => \strtoupper($selector)),
        );
    }

    #[Test]
    public function mapReturnsTheRestUntouchedOnBrokenCss(): void
    {
        self::assertSame(
            'A:IS(B,C){x:1}b{x:',
            RuleSelectors::map('a:is(b,c){x:1}b{x:', static fn (string $selector): string => \strtoupper($selector)),
        );
        self::assertSame(
            'A{x:1}broken tail',
            RuleSelectors::map('a{x:1}broken tail', static fn (string $selector): string => \strtoupper($selector)),
        );
        self::assertSame(
            'A{x:1}}b{x:2}',
            RuleSelectors::map('a{x:1}}b{x:2}', static fn (string $selector): string => \strtoupper($selector)),
        );
    }

    #[Test]
    public function mapDropsARuleWhenTheClosureReturnsEmpty(): void
    {
        self::assertSame(
            '.a{x:1}@media print{.c{x:3}}.d{x:4}',
            RuleSelectors::map(
                '.a{x:1}.drop{x:2}@media print{.drop{x:2}.c{x:3}}.d{x:4}',
                static fn (string $selector): string => '.drop' === $selector ? '' : $selector,
            ),
        );
    }

    #[Test]
    public function mapDoesNotTraverseNestedRulesWithinAnOrdinaryRule(): void
    {
        self::assertSame(
            '.A{x:1;& .b{x:2}}',
            RuleSelectors::map('.a{x:1;& .b{x:2}}', static fn (string $selector): string => \strtoupper($selector)),
        );
    }

    #[Test]
    #[DataProvider('styleRules')]
    public function hasStyleRulesFollowsTheContract(string $css, bool $expected): void
    {
        self::assertSame($expected, RuleSelectors::hasStyleRules($css));
    }

    /** @return iterable<string, array{string, bool}> */
    public static function styleRules(): iterable
    {
        $fontFace = '@charset "UTF-8";@font-face{font-family:A;src:url(/a.woff2)}';

        yield 'charset and font-face only' => [$fontFace, false];
        yield 'root adds no style rule' => [$fontFace . ':root{--a:1}', false];
        yield 'keyframes only' => ['@keyframes k{from{a:1}to{a:2}}', false];
        yield 'ordinary rule' => ['body{margin:0}', true];
        yield 'rule inside media' => ['@media (min-width:1px){.a{x:1}}', true];
        yield 'empty media' => ['@media (min-width:1px){}', false];
        yield 'root and ordinary rule' => [':root{--a:1}.a{x:1}', true];
        yield 'root inside media' => ['@font-face{font-family:A}@media print{:root{--a:1}}', false];
        yield 'empty css' => ['', false];
        yield 'rule before broken tail' => ['a{x:1}b{x:1', true];
        yield 'rule before extra closing brace' => ['a{x:1}}b{x:1}', true];
        yield 'unfinished first rule' => ['a{x:1', false];
        yield 'root in every supported group' => ['@supports (display:grid){@layer base{@container x{:root{--a:1}}}}', false];
        yield 'rule inside nested groups' => ['@supports (display:grid){@layer base{@container x{.a{x:1}}}}', true];
        yield 'root selector list is a style rule' => [':root, body{x:1}', true];
    }
}
