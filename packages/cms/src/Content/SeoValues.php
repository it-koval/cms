<?php

declare(strict_types=1);

namespace Itk\Cms\Content;

/** @internal Shared SEO recommendations and link format. */
final class SeoValues
{
    /** Longest canonical or social image address. */
    public const LINK_MAX = 512;

    /** What search results usually show of a page title. A recommendation only, never enforced on save. */
    public const TITLE_RECOMMENDED = 70;

    /** What search results usually show of a page description. A recommendation only, never enforced on save. */
    public const DESCRIPTION_RECOMMENDED = 160;

    /** A path on the site (starts with one /) or a full http(s):// address, without spaces. */
    public static function isLink(string $value): bool
    {
        return 1 === \preg_match('~^(/(?![/\\\\])|https?://)\S*$~i', $value);
    }
}
