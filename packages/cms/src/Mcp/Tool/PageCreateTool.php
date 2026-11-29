<?php

declare(strict_types=1);

namespace Itk\Cms\Mcp\Tool;

use Itk\Cms\Content\FieldValues;
use Itk\Cms\Content\PageInputRules;
use Itk\Cms\Content\PageService;
use Itk\Cms\Content\SeoValues;
use Itk\Cms\Mcp\AbstractMcpTool;
use Itk\Cms\Mcp\McpContext;
use Itk\Cms\Mcp\McpScopes;
use Itk\Cms\Mcp\McpToolException;
use Itk\Cms\Mcp\Support\FieldInput;
use Itk\Cms\Mcp\Support\Shapes;
use Itk\Cms\Schema\Schema;
use Itk\Cms\Support\Json;

/** @internal */
final class PageCreateTool extends AbstractMcpTool
{
    use FixInput;

    public const SEO_DESCRIPTION = 'SEO string keys: title (recommended ' . SeoValues::TITLE_RECOMMENDED
        . ' characters), description (recommended ' . SeoValues::DESCRIPTION_RECOMMENDED
        . ' characters), ogImage (site path or full http(s):// address, max ' . SeoValues::LINK_MAX
        . ' characters, empty to remove). Longer title or description returns a warning. canonical and robots shown by page_get are not to be sent back.';

    public function __construct(
        private readonly Schema $schema,
        private readonly PageService $pages,
        private readonly FieldValues $values,
        private readonly FieldInput $input,
        private readonly Shapes $shapes,
    ) {
    }

    public function name(): string
    {
        return 'page_create';
    }

    public function description(): string
    {
        return 'Create a new page as a DRAFT in the main language (it is not on the site until published). Needs title, url (starts with /) and optionally a template (default "default"), a parent page, template fields, SEO and sections. '
            . 'Check site_schema for the template and its section types first. Without sections a first-screen section with the title is added. Returns the new page.';
    }

    public function annotations(): array
    {
        return ['readOnly' => false, 'destructive' => false, 'idempotent' => false];
    }

    /** @return array<string, mixed> */
    public function inputSchema(): array
    {
        return self::schema([
            'title' => PageInputRules::TITLE_SCHEMA + ['description' => 'Nonempty page name.'],
            'url' => PageInputRules::ADDRESS_SCHEMA + ['description' => 'Address starting with /, e.g. /about-us (≤255). Must be free.'],
            'template' => self::string('Template key from site_schema; default "default".', 64),
            'parent_id' => self::string('Id of the parent page; omit for the top level (the template decides where it may stand).', 64),
            'fields' => ['type' => 'object', 'description' => 'Template fields by key (see site_schema kind=template).'],
            'seo' => ['type' => 'object', 'description' => self::SEO_DESCRIPTION],
            'sections' => ['type' => 'array', 'description' => 'Sections in order: [{"type": "<section type>", "data": {…fields…}, "hidden": false}]. See site_schema kind=section.', 'maxItems' => 40, 'items' => ['type' => 'object']],
        ], ['title', 'url']);
    }

    public function requiredScope(): string
    {
        return McpScopes::WRITE;
    }

    public function call(array $args, McpContext $context): array
    {
        $key = (string) ($args['template'] ?? 'default');
        $tpl = $this->schema->template($key) ?? throw new McpToolException('No such template: ' . $key . '. Templates: ' . \implode(', ', \array_keys($this->schema->templates())));
        $context->require('pages', 'edit', $key);

        $problems = [];
        if (null !== ($problem = PageService::addressShapeProblem(\trim((string) $args['url'])))) {
            $problems[] = 'url: ' . $problem;
        }
        if (isset($args['fields'])) {
            $problems = [...$problems, ...$this->input->problems($tpl->fieldList(), (array) $args['fields'], [], 'fields')];
        }
        $problems = [...$problems, ...self::seoProblems($args['seo'] ?? null)];
        $sections = null;
        if (isset($args['sections'])) {
            if (!$tpl->hasSections()) {
                $problems[] = 'sections: the template "' . $key . '" has no sections';
            } else {
                $sections = [];
                foreach ((array) $args['sections'] as $i => $s) {
                    $type = (string) ($s['type'] ?? '');
                    $def = $this->schema->section($type);
                    if (null === $def) {
                        $problems[] = \sprintf('sections[%d].type: unknown section type "%s"', $i, $type);
                        continue;
                    }
                    $data = (array) ($s['data'] ?? []);
                    foreach ($this->input->problems($def->fieldList(), $data, [], 'sections[' . $i . '].data') as $p) {
                        $problems[] = $p;
                    }
                    $sections[] = ['id' => Json::nid('s'), 'type' => $type, 'hidden' => !empty($s['hidden']), 'data' => $data + $this->values->defaults($def->fieldList())];
                }
            }
        }
        self::failIf($problems);

        $input = ['template' => $key, 'title' => (string) $args['title'], 'url' => (string) $args['url'], 'parentId' => $args['parent_id'] ?? null];
        if (isset($args['fields'])) {
            $input['fields'] = (array) $args['fields'];
        }
        if (isset($args['seo'])) {
            $input['seo'] = (array) $args['seo'];
        }
        if (null !== $sections) {
            $input['sections'] = $sections;
        }
        $page = $this->pages->create($input);

        $out = ['created' => true, 'note' => 'Saved as a draft; it is not on the site until published.', 'page' => $this->shapes->pageView($this->pages->getDraft($page['id']), false)];
        if (null !== ($warning = self::seoWarning($args['seo'] ?? null))) {
            $out['warning'] = $warning;
        }

        return $out;
    }

    /** @return list<string> */
    public static function seoProblems(mixed $seo): array
    {
        if (null === $seo) {
            return [];
        }
        if (!\is_array($seo)) {
            return ['seo: must be an object {title, description, ogImage}'];
        }
        $out = [];
        foreach ($seo as $k => $v) {
            if (!\in_array($k, ['title', 'description', 'ogImage'], true)) {
                $out[] = \sprintf('seo.%s: unknown key (title, description, ogImage)', $k);
            } elseif (!\is_string($v)) {
                $out[] = \sprintf('seo.%s: must be a string', $k);
            } elseif ('ogImage' === $k) {
                $image = \trim($v);
                if ('' !== $image && (\mb_strlen($image) > SeoValues::LINK_MAX || !SeoValues::isLink($image))) {
                    $out[] = \sprintf('seo.ogImage: a site path starting with / or a full http(s):// address, at most %d characters', SeoValues::LINK_MAX);
                }
            }
        }

        return $out;
    }

    /** A sentence for each sent title or description longer than search results usually show; null when none is. */
    public static function seoWarning(mixed $seo): ?string
    {
        if (!\is_array($seo)) {
            return null;
        }
        $warnings = [];
        foreach (['title' => SeoValues::TITLE_RECOMMENDED, 'description' => SeoValues::DESCRIPTION_RECOMMENDED] as $key => $limit) {
            $value = $seo[$key] ?? null;
            if (\is_string($value) && ($length = \mb_strlen($value)) > $limit) {
                $warnings[] = \sprintf('seo.%s has %d characters; search results usually show about %d.', $key, $length, $limit);
            }
        }

        return [] === $warnings ? null : \implode(' ', $warnings);
    }
}
