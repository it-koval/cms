<?php

declare(strict_types=1);

namespace Itk\Cms\CriticalCss\Model;

/**
 * Ready critical CSS of one page: normally one block without media, the union of the rules of every viewport in source order
 * (crittr keeps the @media wrappers of the source, so the union is right on every screen).
 * When the runs cannot be united (a stylesheet that does not split, or two runs that disagree on the order of rules), one block per media range,
 * adjacent ranges with identical CSS merged. Rows stored before the union hold such blocks too.
 *
 * @internal
 */
final readonly class CriticalStyles
{
    /** @param non-empty-list<array{media: string|null, css: string}> $blocks */
    private function __construct(public array $blocks)
    {
    }

    /**
     * From the CSS of each run, in viewport order. Returns the reason instead of an object when the result must not be stored:
     * a run is empty, has no style rules, or a run or resulting block exceeds $maxBytes (including appended keyframes).
     *
     * @param list<Viewport> $viewports sorted
     * @param list<string> $cssPerViewport same length and order
     */
    public static function fromRuns(array $viewports, array $cssPerViewport, int $maxBytes, string $sourceCss = ''): self|string
    {
        if (\count($viewports) !== \count($cssPerViewport) || [] === $viewports) {
            return 'bad output';
        }
        foreach ($cssPerViewport as $css) {
            if ('' === \trim($css)) {
                return 'empty';
            }
            if (\strlen($css) > $maxBytes) {
                return 'too large';
            }
            if (!RuleSelectors::hasStyleRules($css)) {
                return 'no style rules: only @charset/@font-face were kept; check keep_selectors/remove_selectors';
            }
        }
        $union = 1 === \count(\array_unique($cssPerViewport)) ? $cssPerViewport[0] : CssUnion::of($cssPerViewport);
        if (null !== $union) {
            if (\strlen($union) > $maxBytes) {
                return 'too large';
            }
            $blocks = [['media' => null, 'css' => $union]];
        } else {
            $blocks = self::mediaBlocks($viewports, $cssPerViewport);
        }
        if ('' !== $sourceCss) {
            foreach ($blocks as $i => $block) {
                $blocks[$i]['css'] .= Keyframes::for($block['css'], $sourceCss);
                if (\strlen($blocks[$i]['css']) > $maxBytes) {
                    return 'too large';
                }
            }
        }

        return new self($blocks);
    }

    /**
     * @param non-empty-list<Viewport> $viewports
     * @param non-empty-list<string> $cssPerViewport
     *
     * @return non-empty-list<array{media: string|null, css: string}>
     */
    private static function mediaBlocks(array $viewports, array $cssPerViewport): array
    {
        $ranges = Viewport::mediaRanges($viewports);
        $runs = [];
        foreach ($cssPerViewport as $i => $css) {
            $runs[] = ['from' => $i, 'to' => $i, 'css' => $css];
        }
        $merged = [];
        foreach ($runs as $run) {
            $last = \count($merged) - 1;
            if ($last >= 0 && $merged[$last]['css'] === $run['css']) {
                $merged[$last]['to'] = $run['to'];
            } else {
                $merged[] = $run;
            }
        }
        $blocks = [];
        foreach ($merged as $run) {
            $blocks[] = ['media' => self::range($ranges, $run['from'], $run['to']), 'css' => $run['css']];
        }

        return $blocks;
    }

    /**
     * The range of the first merged viewport widened to the last one: the lower bound of the first and the upper bound of the last.
     *
     * @param list<string|null> $ranges
     */
    private static function range(array $ranges, int $from, int $to): ?string
    {
        $lower = self::bound($ranges[$from], 'min');
        $upper = self::bound($ranges[$to], 'max');
        $parts = \array_values(\array_filter([$lower, $upper], static fn (?string $p): bool => null !== $p));

        return [] === $parts ? null : \implode(' and ', $parts);
    }

    private static function bound(?string $range, string $kind): ?string
    {
        if (null === $range || 1 !== \preg_match('~\(' . $kind . '-width:[^)]+\)~', $range, $m)) {
            return null;
        }

        return $m[0];
    }

    /** @param non-empty-list<array{media: string|null, css: string}> $stored the JSON column of a ready row (written by toStored(), so trusted) */
    public static function fromStored(array $stored): self
    {
        return new self($stored);
    }

    /** @return non-empty-list<array{media: string|null, css: string}> */
    public function toStored(): array
    {
        return $this->blocks;
    }
}
