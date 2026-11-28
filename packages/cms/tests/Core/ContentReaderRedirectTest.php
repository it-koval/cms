<?php

declare(strict_types=1);

namespace Itk\Cms\Tests\Core;

use Itk\Cms\Content\ContentReader;
use Itk\Cms\Content\RedirectService;
use Itk\Cms\Tests\Core\Fixture\ResourceKernelTestCase;
use PHPUnit\Framework\Attributes\Test;

/** ContentReader::redirect(): the redirects of the admin's list as a site reads them. */
final class ContentReaderRedirectTest extends ResourceKernelTestCase
{
    private ContentReader $reader;
    private RedirectService $redirects;

    protected function prepare(): void
    {
        parent::prepare();
        $this->reader = self::getContainer()->get(ContentReader::class);
        $this->redirects = self::getContainer()->get(RedirectService::class);
    }

    protected function clean(): void
    {
        foreach ($this->redirects->all() as $row) {
            if (\str_starts_with($row->fromPath, '/test-')) {
                $this->redirects->remove($row->id);
            }
        }
        parent::clean();
    }

    #[Test]
    public function aGeneralRuleIsFound(): void
    {
        $this->redirects->create('/test-old', '/test-new', 302);

        self::assertSame(['from' => '/test-old', 'to' => '/test-new', 'code' => 302], $this->reader->redirect('/test-old'));
    }

    #[Test]
    public function aRuleWithAQueryIsFound(): void
    {
        $this->redirects->create('/test-old?a=1', '/test-q');

        self::assertSame(['from' => '/test-old?a=1', 'to' => '/test-q', 'code' => 301], $this->reader->redirect('/test-old', 'a=1'));
        self::assertNull($this->reader->redirect('/test-old', 'a=2'));
        self::assertNull($this->reader->redirect('/test-old'));
    }

    #[Test]
    public function theGeneralRuleBeatsTheRuleWithAQuery(): void
    {
        $this->redirects->create('/test-old?a=1', '/test-q');
        $this->redirects->create('/test-old', '/test-general');

        self::assertSame('/test-general', $this->reader->redirect('/test-old', 'a=1')['to'] ?? null);
    }

    #[Test]
    public function theCaseOfThePathAndATrailingSlashDoNotMatter(): void
    {
        $this->redirects->create('/test-old', '/test-new');

        self::assertSame('/test-new', $this->reader->redirect('/TEST-Old/')['to'] ?? null);
    }

    #[Test]
    public function theOrderOfQueryParametersDoesNotMatterAndTheCaseOfValuesIsKept(): void
    {
        $this->redirects->create('/test-old?b=2&a=Xy', '/test-q');

        self::assertSame('/test-q', $this->reader->redirect('/test-old', 'a=Xy&b=2')['to'] ?? null);
        self::assertNull($this->reader->redirect('/test-old', 'a=xy&b=2'));
    }

    #[Test]
    public function anEmptyQueryDoesNotLookForARuleWithAQuery(): void
    {
        $this->redirects->create('/test-old?a=1', '/test-q');

        self::assertNull($this->reader->redirect('/test-old', ''));
        self::assertNull($this->reader->redirect('/test-old', null));
    }

    #[Test]
    public function noRuleIsNull(): void
    {
        self::assertNull($this->reader->redirect('/test-nothing-here'));
    }

    #[Test]
    public function theRedirectMadeByAChangedAddressOfALivePageIsFound(): void
    {
        $p = $this->page('default', 'Тариф', '/test-tariffs');
        $this->pages->publish($p['id']);
        $this->pages->update($p['id'], 'ru', ['url' => '/test-plans']);
        $this->pages->publish($p['id']);

        $found = $this->reader->redirect('/test-tariffs');
        self::assertSame('/test-plans', $found['to'] ?? null);
        self::assertSame('/test-tariffs', $found['from'] ?? null);
    }
}
