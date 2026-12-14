<?php

declare(strict_types=1);

namespace Itk\Cms\CriticalCss\Model;

/** @internal */
final class Keyframes
{
    /** The @keyframes of $source that the declarations of $critical name, as text to append to $critical ('' when none). */
    public static function for(string $critical, string $source): string
    {
        $names = [];
        \preg_match_all('~(?<![\w-])(?:-webkit-)?animation(?:-name)?\s*:\s*([^;{}]*)~i', $critical, $matches);
        foreach ($matches[1] as $value) {
            foreach (\preg_split('~[\s,()]+~', $value, -1, \PREG_SPLIT_NO_EMPTY) ?: [] as $token) {
                $name = \trim($token, '"\'');
                if ('' !== $name && !\str_starts_with($name, '--') && '.' !== $name[0] && !\ctype_digit($name[0])) {
                    $names[$name] = true;
                }
            }
        }
        if ([] === $names) {
            return '';
        }
        $out = '';
        foreach (CssUnion::split($source) ?? [] as $item) {
            if (1 !== \preg_match('~^@(?:-webkit-)?keyframes\s+(.+)$~is', $item['prelude'] ?? '', $m)) {
                continue;
            }
            $name = \trim(\trim($m[1]), '"\'');
            if (isset($names[$name]) && !\str_contains($critical, $item['text'])) {
                $out .= $item['text'];
            }
        }

        return $out;
    }
}
