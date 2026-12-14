<?php

declare(strict_types=1);

namespace Itk\Cms\CriticalCss\Model;

/** @internal */
final class RuleSelectors
{
    private const MAX_EXPANDED = 32;

    /** @param \Closure(string): string $fn gets the trimmed selector list of each style rule; returns the new list, or '' to drop the rule */
    public static function map(string $css, \Closure $fn): string
    {
        $out = '';
        $pos = 0;
        while (null !== ($stop = CssUnion::scanTo($css, $pos, ';{'))) {
            $prelude = \substr($css, $pos, $stop - $pos);
            if (';' === $css[$stop]) {
                $out .= $prelude . ';';
                $pos = $stop + 1;
                continue;
            }
            $end = CssUnion::closing($css, $stop + 1);
            if (null === $end) {
                break;
            }
            $body = \substr($css, $stop + 1, $end - $stop - 1);
            $pos = $end + 1;
            $trim = \trim($prelude);
            if (\str_starts_with($trim, '@')) {
                if (1 === \preg_match('~^@([a-z-]+)~i', $trim, $m) && \in_array(\strtolower($m[1]), ['media', 'supports', 'layer', 'container'], true)) {
                    $body = self::map($body, $fn);
                }
            } elseif (!\str_contains($trim, '}')) {
                $new = $fn($trim);
                if ('' === $new) {
                    continue;
                }
                if ($new !== $trim) {
                    $prelude = \substr_replace($prelude, $new, \strlen($prelude) - \strlen(\ltrim($prelude)), \strlen($trim));
                }
            }
            $out .= $prelude . '{' . $body . '}';
        }

        return $out . \substr($css, $pos);
    }

    public static function hasStyleRules(string $css): bool
    {
        $found = false;
        self::map($css, static function (string $sel) use (&$found): string {
            if (':root' !== $sel) {
                $found = true;
            }

            return $sel;
        });

        return $found;
    }

    public static function hasBracketComma(string $selectorList): bool
    {
        return self::scan($selectorList)['inner'];
    }

    /** @return array{top: list<int>, inner: bool} */
    private static function scan(string $s): array
    {
        $top = [];
        $inner = false;
        $depth = 0;
        $quote = null;
        for ($i = 0, $len = \strlen($s); $i < $len; ++$i) {
            $c = $s[$i];
            if ('\\' === $c) {
                ++$i;
            } elseif (',' === $c) {
                if (0 === $depth && null === $quote) {
                    $top[] = $i;
                } else {
                    $inner = true;
                }
            } elseif (null !== $quote) {
                if ($quote === $c) {
                    $quote = null;
                }
            } elseif ('"' === $c || "'" === $c) {
                $quote = $c;
            } elseif ('(' === $c || '[' === $c) {
                ++$depth;
            } elseif (')' === $c || ']' === $c) {
                $depth = \max(0, $depth - 1);
            }
        }

        return ['top' => $top, 'inner' => $inner];
    }

    /** @return list<string> */
    private static function splitList(string $s): array
    {
        $start = 0;
        $parts = [];
        foreach (self::scan($s)['top'] as $comma) {
            $parts[] = \trim(\substr($s, $start, $comma - $start));
            $start = $comma + 1;
        }
        $parts[] = \trim(\substr($s, $start));

        return $parts;
    }

    public static function expandWhere(string $selectorList): string
    {
        if (!\str_contains($selectorList, ',') || false === \stripos($selectorList, ':where(')) {
            return $selectorList;
        }
        $out = [];
        $changed = false;
        foreach (self::splitList($selectorList) as $part) {
            $expanded = self::expandOne($part) ?? [$part];
            $changed = $changed || [$part] !== $expanded;
            \array_push($out, ...$expanded);
        }

        return $changed ? \implode(', ', \array_values(\array_unique($out))) : $selectorList;
    }

    /** @return list<string>|null */
    private static function expandOne(string $sel): ?array
    {
        $where = self::findWhere($sel);
        if (null === $where) {
            return [$sel];
        }
        $variants = [];
        foreach ($where['alts'] as $alt) {
            $sub = '' === $alt ? null : self::expandOne($alt);
            if (null === $sub || \count($variants) + \count($sub) > self::MAX_EXPANDED) {
                return null;
            }
            \array_push($variants, ...$sub);
        }
        $prefix = \substr($sel, 0, $where['start']);
        $suffix = \substr($sel, $where['end']);
        $out = [];
        foreach ($variants as $variant) {
            $expanded = self::expandOne($prefix . ':where(' . $variant . ')' . $suffix);
            if (null === $expanded || \count($out) + \count($expanded) > self::MAX_EXPANDED) {
                return null;
            }
            \array_push($out, ...$expanded);
        }

        return $out;
    }

    /** @return array{start: int, end: int, alts: list<string>}|null */
    private static function findWhere(string $sel): ?array
    {
        $depth = 0;
        $start = null;
        for ($i = 0, $len = \strlen($sel); $i < $len; $i = CssUnion::skipOpaque($sel, $i)) {
            $c = $sel[$i];
            if (0 === $depth && ':' === $c && 0 === \strncasecmp(\substr($sel, $i, 7), ':where(', 7)) {
                $start = $i;
            } elseif ('(' === $c || '[' === $c) {
                ++$depth;
            } elseif (')' === $c || ']' === $c) {
                $depth = \max(0, $depth - 1);
                if (0 === $depth && null !== $start && ')' === $c) {
                    $alts = self::splitList(\substr($sel, $start + 7, $i - $start - 7));
                    if (\count($alts) > 1) {
                        return ['start' => $start, 'end' => $i + 1, 'alts' => $alts];
                    }
                    $start = null;
                }
            }
        }

        return null;
    }
}
