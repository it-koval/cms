<?php

declare(strict_types=1);

namespace Itk\Cms\Support;

/**
 * Advertising tags in a query string: they do not change a page, so they are not part of its cache key or ETag.
 *
 * @internal
 */
final class TrackingQuery
{
    public const PREFIX = 'utm_';
    public const NAMES = ['yclid', 'ysclid', '_openstat', 'gclid', 'gbraid', 'wbraid', 'dclid', 'fbclid', 'msclkid'];

    /** The query string without the advertising tags; '' when nothing else is left. */
    public static function rest(?string $queryString): string
    {
        if (null === $queryString || '' === $queryString) {
            return '';
        }
        $rest = [];
        foreach (\explode('&', $queryString) as $segment) {
            if ('' === $segment) {
                continue;
            }
            $name = \strtolower(\rawurldecode(\explode('=', $segment, 2)[0]));
            if (!\str_contains($name, '[') && (\str_starts_with($name, self::PREFIX) || \in_array($name, self::NAMES, true))) {
                continue;
            }
            $rest[] = $segment;
        }

        return \implode('&', $rest);
    }
}
