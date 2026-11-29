<?php

declare(strict_types=1);

namespace Itk\Cms\Twig;

use Itk\Cms\Content\SeoResolver;
use Twig\Extension\RuntimeExtensionInterface;

/**
 * itk_seo([defaults]): the meta tags of the page being rendered, for ANY address (a CMS page or a route of the site).
 * A site layout prints them: <title>{{ seo.title }}</title>, <meta name="description" ...>, and so on.
 *
 *   {% set seo = itk_seo({ title: 'Мой сайт', robots: 'index,follow' }) %}
 *
 * Returns { title, description, robots, canonical, ogImage, rule, alternates }:
 *   title        SEO rule of the address, else the page's SEO title, else the page title, else defaults.title
 *   description  rule, else the page's, else defaults.description
 *   robots       rule, else the page version's, else defaults.robots ('' = print nothing, or the site's own default)
 *   canonical    rule, else the page version's, else defaults.canonical, else the generated canonical of a live page when available
 *   ogImage      rule, else the rendered page version's, else defaults.ogImage; site paths use the configured SEO origin when available
 *   rule         id of the SEO rule that took part, or null
 * A rule only overrides the fields it fills in. On an error page the rules are not applied.
 *
 * @internal
 */
final class SeoRuntime implements RuntimeExtensionInterface
{
    public function __construct(private readonly SeoResolver $seo)
    {
    }

    /**
     * @param array<string, mixed> $context the Twig context: `page` is read from it when there is one
     * @param array<string, mixed> $defaults
     *
     * @return array{title: string, description: string, robots: string, canonical: string, ogImage: string, rule: string|null, alternates: list<array{hreflang: string, href: string}>}
     */
    public function seo(array $context, array $defaults = []): array
    {
        $page = \is_array($context['page'] ?? null) ? $context['page'] : [];
        $seo = \is_array($page['seo'] ?? null) ? $page['seo'] : [];
        if (!\array_key_exists('rule', $seo)) { // not rendered by PageRenderer: the rule of the requested address is not laid over it yet
            $seo = $this->seo->apply($seo, $this->seo->forRequest());
        }

        $meta = $this->seo->meta($seo, \is_scalar($page['title'] ?? null) ? (string) $page['title'] : '', $defaults);
        $livePage = isset($page['id']) && !($context['itk_preview'] ?? false);
        if ('' === $meta['canonical'] && $livePage) {
            $meta['canonical'] = (string) ($page['seo_canonical'] ?? '');
        }
        $meta['alternates'] = $livePage && !\str_contains(\strtolower($meta['robots']), 'noindex')
            ? (array) ($page['seo_alternates'] ?? []) : [];

        return $meta;
    }
}
