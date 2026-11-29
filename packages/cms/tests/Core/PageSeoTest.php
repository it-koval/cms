<?php

declare(strict_types=1);

namespace Itk\Cms\Tests\Core;

use Doctrine\DBAL\Connection;
use Doctrine\ORM\EntityManagerInterface;
use Itk\Cms\Content\ContentException;
use Itk\Cms\Content\PageService;
use Itk\Cms\Content\SeoRuleService;
use Itk\Cms\Content\SettingsService;
use Itk\Cms\Content\SitemapBuilder;
use Itk\Cms\Entity\MediaFile;
use Itk\Cms\Entity\Page;
use Itk\Cms\Entity\PageTranslation;
use Itk\Cms\Entity\User;
use Itk\Cms\Event\RecordCreating;
use Itk\Cms\Event\RecordUpdating;
use Itk\Cms\Field\Text;
use Itk\Cms\I18n\I18n;
use Itk\Cms\Media\MediaService;
use Itk\Cms\Rendering\PageCache;
use Itk\Cms\Resource\ResourceRegistry;
use Itk\Cms\Resource\TemplateResource;
use Itk\Cms\Schema\Schema;
use Itk\Cms\Security\UserManager;
use Itk\Cms\Security\Viewer;
use Itk\Cms\Tests\App\TestKernel;
use PHPUnit\Framework\Attributes\Test;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\RequestStack;
use Symfony\Component\HttpKernel\KernelInterface;
use Symfony\Component\Security\Core\Authentication\Token\UsernamePasswordToken;
use Twig\Environment;

/** Page SEO through the admin API, site API and rendered pages. */
final class PageSeoTest extends WebTestCase
{
    private KernelBrowser $client;
    private Connection $connection;
    private User $user;
    private string $csrf = '';
    private string $suffix;

    /** @param array<string, mixed> $options */
    protected static function createKernel(array $options = []): KernelInterface
    {
        return new TestKernel('test', $options['debug'] ?? false, itk: [
            'main_locale' => 'ru',
            'locales' => ['ru' => ['name' => 'Russian'], 'en' => ['name' => 'English'], 'kk' => ['name' => 'Kazakh']],
        ]);
    }

    protected function setUp(): void
    {
        $this->client = static::createClient();
        $this->client->disableReboot();
        $this->suffix = \bin2hex(\random_bytes(6));
        $c = self::getContainer();
        $this->connection = $c->get(Connection::class);
        $this->connection->beginTransaction();
        $c->get(ResourceRegistry::class)->add(new class extends TemplateResource {
            public function key(): string
            {
                return 'test_page_seo';
            }

            public function title(): string
            {
                return 'SEO write fixture';
            }

            public function fields(): iterable
            {
                yield Text::make('Subtitle', 'subtitle');
            }

            public function sections(): string|false
            {
                return false;
            }
        });
        $this->user = $c->get(UserManager::class)->create('test-page-seo-' . $this->suffix . '@example.com', 'SEO editor', 'admin', 'password-for-test');
        $this->client->loginUser($this->user, 'itk_admin');
        $this->csrf = (string) $this->api('GET', 'me')['csrf'];
        $c->get(PageCache::class)->clear();
    }

    protected function tearDown(): void
    {
        try {
            if (isset($this->connection)) {
                $this->connection->rollBack();
                self::getContainer()->get(SitemapBuilder::class)->forget();
                self::getContainer()->get(PageCache::class)->clear();
            }
        } finally {
            parent::tearDown();
        }
    }

    private function pages(): PageService
    {
        self::getContainer()->get('security.token_storage')->setToken(new UsernamePasswordToken($this->user, 'itk_admin', []));

        return self::getContainer()->get(PageService::class);
    }

    /**
     * @param array<string, mixed> $body
     *
     * @return array<string, mixed>
     */
    private function api(string $method, string $path, array $body = [], int $status = 200): array
    {
        $this->client->request($method, '/admin/api/' . $path, [], [], ['CONTENT_TYPE' => 'application/json', 'HTTP_X_CSRF_TOKEN' => $this->csrf], [] === $body ? null : \json_encode($body, \JSON_THROW_ON_ERROR));
        $text = (string) $this->client->getResponse()->getContent();
        self::assertSame($status, $this->client->getResponse()->getStatusCode(), $text);

        return (array) \json_decode($text, true, flags: \JSON_THROW_ON_ERROR);
    }

    /**
     * @param array<string, mixed> $data
     *
     * @return array<string, mixed>
     */
    private function page(array $data = []): array
    {
        return $this->pages()->create($data + ['title' => 'SEO page', 'url' => '/test-page-seo-' . $this->suffix . '-' . \bin2hex(\random_bytes(3))]);
    }

    private function translation(string $id, string $locale = 'ru'): PageTranslation
    {
        $t = $this->pages()->find($id)->translation($locale);
        self::assertNotNull($t);

        return $t;
    }

    /** @return array<string, string> */
    private function seo(): array
    {
        return ['title' => 'Search title', 'description' => 'Search description', 'ogImage' => '/uploads/original.jpg', 'canonical' => '/original', 'robots' => 'noindex,follow'];
    }

    private function html(string $url): string
    {
        $this->client->request('GET', $url);
        self::assertResponseIsSuccessful();

        return (string) $this->client->getResponse()->getContent();
    }

    private function publicHtml(string $url): string
    {
        $cookies = $this->client->getCookieJar()->all();
        $this->client->getCookieJar()->clear();
        try {
            return $this->html($url);
        } finally {
            foreach ($cookies as $cookie) {
                $this->client->getCookieJar()->set($cookie);
            }
        }
    }

    #[Test]
    public function listSettingsPatchKeepsSeoKeysThatWereNotSent(): void
    {
        $page = $this->page(['seo' => ['title' => 'Search title', 'description' => 'Search description']]);
        $this->api('PATCH', 'pages/' . $page['id'], ['seo' => ['ogImage' => '/uploads/original.jpg', 'canonical' => '/original', 'robots' => 'noindex,follow']]);
        $saved = $this->api('PATCH', 'pages/' . $page['id'], ['seo' => ['title' => 'Changed title']]);

        self::assertEquals(['title' => 'Changed title'] + $this->seo(), $saved['seo']);
        self::assertEquals($saved['seo'], $this->api('GET', 'pages/' . $page['id'] . '/draft')['page']['seo']);
    }

    #[Test]
    public function autosaveWithoutSeoAndWithAPartialSeoKeepsTheOtherKeys(): void
    {
        $page = $this->page(['seo' => $this->seo()]);
        $saved = $this->api('PUT', 'pages/' . $page['id'] . '/draft', ['sections' => [['id' => 'seo-text', 'type' => 'text', 'data' => ['text' => '<p>Changed section</p>']]]]);
        self::assertEquals($this->seo(), $saved['seo']);
        $saved = $this->api('PUT', 'pages/' . $page['id'] . '/draft', ['seo' => ['title' => 'Autosaved title']]);
        self::assertEquals(['title' => 'Autosaved title'] + $this->seo(), $saved['seo']);
    }

    #[Test]
    public function explicitEmptyOrNullRemovesOptionalKeys(): void
    {
        $page = $this->page(['seo' => $this->seo()]);
        foreach (['', null] as $empty) {
            $this->pages()->update($page['id'], 'ru', ['seo' => $this->seo()]);
            $saved = $this->pages()->update($page['id'], 'ru', ['seo' => ['ogImage' => $empty]]);
            self::assertArrayNotHasKey('ogImage', $saved['seo']);
            self::assertArrayNotHasKey('ogImage', $this->translation($page['id'])->draft['seo']);
            self::assertSame('/original', $saved['seo']['canonical']);
            self::assertSame('Search description', $saved['seo']['description']);
        }
        $saved = $this->pages()->saveDraft($page['id'], 'ru', ['seo' => ['canonical' => '  ', 'robots' => null, 'title' => null, 'description' => null]]);
        self::assertSame(['title' => '', 'description' => ''], $saved['seo']);
    }

    #[Test]
    public function invalidSeoValuesAreRejectedAndEmptySeoDoesNotReplaceAnything(): void
    {
        $page = $this->page(['seo' => $this->seo()]);
        foreach (['title', 'description', 'ogImage', 'canonical', 'robots'] as $key) {
            $error = $this->api('PATCH', 'pages/' . $page['id'], ['seo' => [$key => ['x']]], 422);
            self::assertSame(I18n::t('content.seo_value_invalid'), $error['error']);
            self::assertEquals($this->seo(), $this->api('GET', 'pages/' . $page['id'] . '/draft')['page']['seo']);
        }
        $error = $this->api('PATCH', 'pages/' . $page['id'], ['seo' => ['ogImage' => 'javascript:alert(1)', 'title' => ['x']]], 422);
        self::assertSame(I18n::t('content.seo_value_invalid'), $error['error']);
        foreach ([null, [], 'ignored'] as $empty) {
            $saved = $this->pages()->update($page['id'], 'ru', ['seo' => $empty]);
            self::assertEquals($this->seo(), $saved['seo']);
        }
        $error = $this->api('POST', 'pages', ['title' => 'Invalid SEO value', 'url' => '/test-page-seo-invalid-value-' . $this->suffix, 'seo' => ['title' => ['x']]], 422);
        self::assertSame(I18n::t('content.seo_value_invalid'), $error['error']);
    }

    #[Test]
    public function invalidAndOverlongImagesDoNotChangeTheDraft(): void
    {
        $page = $this->page(['seo' => $this->seo()]);
        $em = self::getContainer()->get(EntityManagerInterface::class);
        $t = $this->translation($page['id']);
        $em->refresh($t);
        $before = $t->draft;
        foreach (['javascript:alert(1)', '//evil.example/x.png', '/ a.png', '/\\evil.example/x.png', 'a.png', 'ftp://example.com/a.png'] as $image) {
            foreach ([['PATCH', 'pages/' . $page['id']], ['PUT', 'pages/' . $page['id'] . '/draft']] as [$method, $path]) {
                $error = $this->api($method, $path, ['seo' => ['ogImage' => $image]], 422);
                self::assertSame(I18n::t('content.page_og_image_invalid'), $error['error']);
                self::assertSame($before, $this->translation($page['id'])->draft);
            }
        }
        $error = $this->api('POST', 'pages', ['title' => 'Invalid SEO image', 'url' => '/test-page-seo-invalid-image-' . $this->suffix, 'seo' => ['ogImage' => 'javascript:alert(1)']], 422);
        self::assertSame(I18n::t('content.page_og_image_invalid'), $error['error']);
        $longest = '/' . \str_repeat('a', 511);
        foreach ([['PATCH', 'pages/' . $page['id']], ['PUT', 'pages/' . $page['id'] . '/draft']] as [$method, $path]) {
            $saved = $this->api($method, $path, ['seo' => ['ogImage' => $longest]]);
            self::assertSame($longest, $saved['seo']['ogImage']);
            $t = $this->translation($page['id']);
            $em->refresh($t);
            $before = $t->draft;
            $error = $this->api($method, $path, ['seo' => ['ogImage' => '/' . \str_repeat('a', 512)]], 422);
            self::assertSame(I18n::t('content.page_og_image_too_long', ['max' => 512]), $error['error']);
            self::assertSame($before, $this->translation($page['id'])->draft);
            $saved = $this->api($method, $path, ['seo' => ['ogImage' => ' https://cdn.example.com/a.jpg ']]);
            self::assertSame('https://cdn.example.com/a.jpg', $saved['seo']['ogImage']);
        }
    }

    #[Test]
    public function anInvalidImageCannotLeakSharedChangesIntoTheNextWrite(): void
    {
        $parent = $this->page(['title' => 'Original parent']);
        $otherParent = $this->page(['title' => 'Other parent']);
        $page = $this->page(['parentId' => $parent['id'], 'seo' => $this->seo()]);
        $this->pages()->addTranslation($page['id'], 'en', 'ru');
        $other = $this->page(['title' => 'Unrelated']);
        $before = [];
        $em = self::getContainer()->get(EntityManagerInterface::class);
        foreach (['ru', 'en'] as $locale) {
            $t = $this->translation($page['id'], $locale);
            $em->refresh($t);
            $before[$locale] = $t->draft;
        }
        try {
            $this->pages()->update($page['id'], 'ru', ['parentId' => $otherParent['id'], 'template' => 'test_page_seo', 'seo' => ['ogImage' => 'javascript:alert(1)']]);
            self::fail('Invalid image must reject the entire update');
        } catch (ContentException $e) {
            self::assertSame(422, $e->status());
            self::assertSame(I18n::t('content.page_og_image_invalid'), $e->getMessage());
        }
        self::assertTrue($em->isOpen());
        self::assertSame($em, self::getContainer()->get(EntityManagerInterface::class));
        $this->pages()->update($other['id'], 'ru', ['title' => 'Successful subsequent write']);
        $em->clear();
        $stored = $em->find(Page::class, $page['id']);
        self::assertNotNull($stored);
        self::assertSame($parent['id'], $stored->parentId());
        self::assertSame('default', $stored->template);
        foreach (['ru', 'en'] as $locale) {
            self::assertSame($before[$locale], $stored->translation($locale)->draft);
        }
        self::assertSame('Successful subsequent write', $this->pages()->get($other['id'], 'ru')['title']);
    }

    #[Test]
    public function anUnchangedLegacyImageSurvivesAFullDraftAndAPartialUpdate(): void
    {
        $page = $this->page(['seo' => $this->seo()]);
        foreach (['javascript:legacy-image', '/' . \str_repeat('a', 512), ' images/legacy.png '] as $legacy) {
            $t = $this->translation($page['id']);
            $t->draft['seo']['ogImage'] = $legacy;
            self::getContainer()->get(EntityManagerInterface::class)->flush();
            $draft = $this->pages()->getDraft($page['id'], 'ru')['page'];
            self::assertSame(\trim($legacy), $this->pages()->saveDraft($page['id'], 'ru', $draft)['seo']['ogImage']);
            self::assertSame(\trim($legacy), $this->pages()->update($page['id'], 'ru', ['seo' => ['title' => 'New title']])['seo']['ogImage']);
            $error = $this->api('PATCH', 'pages/' . $page['id'], ['seo' => ['ogImage' => 'images/other.png']], 422);
            self::assertSame(I18n::t('content.page_og_image_invalid'), $error['error']);
            self::assertSame(\trim($legacy), $this->pages()->get($page['id'], 'ru')['seo']['ogImage']);
        }
    }

    #[Test]
    public function mergingLegacySeoKeepsScalarStringsAndDropsMalformedValues(): void
    {
        $page = $this->page();
        foreach (['update', 'saveDraft'] as $method) {
            $t = $this->translation($page['id']);
            $t->draft['seo'] = ['title' => true, 'description' => 17, 'robots' => false, 'canonical' => 42, 'ogImage' => null, 'unknown' => 'ignored'];
            self::getContainer()->get(EntityManagerInterface::class)->flush();
            $saved = $this->pages()->$method($page['id'], 'ru', ['seo' => ['ogImage' => '/uploads/repaired.jpg']]);
            self::assertSame(['title' => '1', 'description' => '17', 'robots' => '', 'canonical' => '42', 'ogImage' => '/uploads/repaired.jpg'], $saved['seo']);

            $t = $this->translation($page['id']);
            $t->draft['seo'] = ['title' => null, 'description' => ['broken'], 'robots' => ['broken'], 'canonical' => null, 'ogImage' => ['broken']];
            self::getContainer()->get(EntityManagerInterface::class)->flush();
            $saved = $this->pages()->$method($page['id'], 'ru', ['seo' => ['title' => 'Repaired']]);
            self::assertSame(['title' => 'Repaired', 'description' => ''], $saved['seo']);

            $t = $this->translation($page['id']);
            $t->draft['seo']['ogImage'] = ['broken'];
            self::getContainer()->get(EntityManagerInterface::class)->flush();
            $saved = $this->pages()->$method($page['id'], 'ru', ['seo' => ['ogImage' => '/uploads/repaired.jpg']]);
            self::assertSame('/uploads/repaired.jpg', $saved['seo']['ogImage']);
        }
    }

    #[Test]
    public function anImageOnlyChangeAndRemovalCanBePublished(): void
    {
        $page = $this->page();
        $this->pages()->publish($page['id'], 'ru');
        $saved = $this->pages()->saveDraft($page['id'], 'ru', ['seo' => ['ogImage' => '/uploads/new.jpg']]);
        self::assertTrue($saved['changed']);
        self::assertContains('seo.ogImage', \array_column($this->pages()->getDraft($page['id'], 'ru')['changes'], 'key'));
        self::assertTrue($this->pages()->row($this->pages()->find($page['id']), 'ru')['changed']);
        $this->pages()->publish($page['id'], 'ru');
        self::assertSame('/uploads/new.jpg', $this->pages()->getPublished($page['id'], 'ru')['seo']['ogImage']);
        self::assertFalse($this->pages()->row($this->pages()->find($page['id']), 'ru')['changed']);
        $saved = $this->pages()->saveDraft($page['id'], 'ru', ['seo' => ['ogImage' => '']]);
        self::assertTrue($saved['changed']);
        self::assertContains('seo.ogImage', \array_column($this->pages()->getDraft($page['id'], 'ru')['changes'], 'key'));
        self::assertTrue($this->pages()->row($this->pages()->find($page['id']), 'ru')['changed']);
        $this->pages()->publish($page['id'], 'ru');
        self::assertArrayNotHasKey('ogImage', $this->pages()->getPublished($page['id'], 'ru')['seo']);
        self::assertSame([], $this->pages()->getDraft($page['id'], 'ru')['changes']);
    }

    #[Test]
    public function emptyNullAndMissingImagesDoNotCreatePhantomChanges(): void
    {
        $page = $this->page();
        $this->pages()->publish($page['id'], 'ru');
        foreach ([['', null], [null, ''], [null, null]] as [$live, $draft]) {
            $t = $this->translation($page['id']);
            unset($t->published['seo']['ogImage'], $t->draft['seo']['ogImage']);
            if (null !== $live) {
                $t->published['seo']['ogImage'] = $live;
            }
            if (null !== $draft) {
                $t->draft['seo']['ogImage'] = $draft;
            }
            self::getContainer()->get(EntityManagerInterface::class)->flush();
            self::assertSame([], $this->pages()->getDraft($page['id'], 'ru')['changes']);
            self::assertFalse($this->pages()->row($this->pages()->find($page['id']), 'ru')['changed']);
        }
        $t = $this->translation($page['id']);
        $t->draft['seo']['ogImage'] = null;
        $t->published['seo']['ogImage'] = '';
        self::getContainer()->get(EntityManagerInterface::class)->flush();
        self::assertSame([], $this->pages()->getDraft($page['id'], 'ru')['changes']);
    }

    #[Test]
    public function malformedOldSeoValuesDoNotBreakTheListOfChanges(): void
    {
        $page = $this->page();
        $this->pages()->publish($page['id'], 'ru');
        $t = $this->translation($page['id']);
        $t->draft['seo']['description'] = ['broken'];
        $t->published['seo']['ogImage'] = ['broken'];
        self::getContainer()->get(EntityManagerInterface::class)->flush();
        $keys = \array_column($this->pages()->getDraft($page['id'], 'ru')['changes'], 'key');
        self::assertContains('seo.description', $keys);
        self::assertContains('seo.ogImage', $keys);
        self::assertTrue($this->pages()->row($this->pages()->find($page['id']), 'ru')['changed']);
    }

    #[Test]
    public function restoringASnapshotReplacesSeoAndAcceptsLegacyImages(): void
    {
        $page = $this->page(['seo' => ['description' => 'Old description']]);
        $snapshot = $this->translation($page['id'])->draft;
        $this->pages()->update($page['id'], 'ru', ['seo' => $this->seo()]);
        $restored = $this->pages()->restoreVersion($page['id'], 'ru', $snapshot);
        self::assertSame($snapshot['seo'], $restored['seo']);
        self::assertArrayNotHasKey('ogImage', $restored['seo']);
        $emptySnapshot = $snapshot;
        $emptySnapshot['seo'] = [];
        self::assertSame(['title' => '', 'description' => ''], $this->pages()->restoreVersion($page['id'], 'ru', $emptySnapshot)['seo']);
        unset($emptySnapshot['seo']);
        self::assertSame(['title' => '', 'description' => ''], $this->pages()->restoreVersion($page['id'], 'ru', $emptySnapshot)['seo']);
        $snapshot['seo']['ogImage'] = 'javascript:historic-image';
        $restored = $this->pages()->restoreVersion($page['id'], 'ru', $snapshot);
        self::assertSame('javascript:historic-image', $restored['seo']['ogImage']);
        $snapshot['seo']['ogImage'] = '';
        self::assertArrayNotHasKey('ogImage', $this->pages()->restoreVersion($page['id'], 'ru', $snapshot)['seo']);
    }

    #[Test]
    public function longSearchTextIsAcceptedByUpdateAndSaveDraft(): void
    {
        $page = $this->page();
        $seo = ['title' => \str_repeat('t', 100), 'description' => \str_repeat('d', 300)];
        self::assertSame($seo, $this->pages()->update($page['id'], 'ru', ['seo' => $seo])['seo']);
        $seo = ['title' => \str_repeat('u', 100), 'description' => \str_repeat('e', 300)];
        self::assertSame($seo, $this->pages()->saveDraft($page['id'], 'ru', ['seo' => $seo])['seo']);
    }

    #[Test]
    public function imagesArePerLanguageAndCopyingExcludesOnlyCanonical(): void
    {
        $page = $this->page();
        $this->pages()->addTranslation($page['id'], 'en', null);
        $this->pages()->update($page['id'], 'ru', ['seo' => $this->seo()]);
        self::assertArrayNotHasKey('ogImage', $this->pages()->get($page['id'], 'en')['seo']);
        $this->pages()->update($page['id'], 'en', ['seo' => ['ogImage' => '/uploads/english.jpg']]);
        self::assertSame('/uploads/original.jpg', $this->pages()->get($page['id'], 'ru')['seo']['ogImage']);
        self::assertSame('/uploads/english.jpg', $this->pages()->get($page['id'], 'en')['seo']['ogImage']);
        $copy = $this->pages()->addTranslation($page['id'], 'kk', 'ru');
        self::assertSame('/uploads/original.jpg', $copy['seo']['ogImage']);
        self::assertSame('noindex,follow', $copy['seo']['robots']);
        self::assertArrayNotHasKey('canonical', $copy['seo']);
        self::assertSame('/original', $this->pages()->get($page['id'], 'ru')['seo']['canonical']);
    }

    #[Test]
    public function updateHooksReceivePartialSeoBeforeTheServiceMergesIt(): void
    {
        $page = $this->page(['seo' => $this->seo()]);
        $seen = [];
        $listener = static function (RecordUpdating $event) use ($page, &$seen): void {
            if ($event->record?->id === $page['id']) {
                $seen[] = \array_key_exists('seo', $event->data) ? $event->data['seo'] : 'none';
                if (\array_key_exists('seo', $event->data)) {
                    $event->data['seo']['title'] = 'Changed by hook';
                }
            }
        };
        $events = self::getContainer()->get('event_dispatcher');
        $events->addListener(RecordUpdating::class, $listener);
        try {
            $saved = $this->pages()->update($page['id'], 'ru', ['seo' => ['title' => 'Sent title']]);
            $this->pages()->update($page['id'], 'ru', ['title' => 'Only the name']);
        } finally {
            $events->removeListener(RecordUpdating::class, $listener);
        }
        self::assertSame([['title' => 'Sent title'], 'none'], $seen);
        self::assertEquals(['title' => 'Changed by hook'] + $this->seo(), $saved['seo']);
    }

    #[Test]
    public function aHookThatReturnsSeoWithoutAKeyDoesNotRemoveIt(): void
    {
        $page = $this->page(['seo' => $this->seo()]);
        $listener = static function (RecordUpdating $event) use ($page): void {
            if ($event->record?->id === $page['id']) {
                $event->data['seo'] = ['title' => 'Hooked'];
            }
        };
        $events = self::getContainer()->get('event_dispatcher');
        $events->addListener(RecordUpdating::class, $listener);
        try {
            $saved = $this->pages()->update($page['id'], 'ru', ['seo' => ['description' => 'Sent']]);
        } finally {
            $events->removeListener(RecordUpdating::class, $listener);
        }
        self::assertEquals(['title' => 'Hooked'] + $this->seo(), $saved['seo']);
    }

    #[Test]
    public function pageImageRendersAsAnAbsoluteUrlAndAnAddressRuleWins(): void
    {
        self::getContainer()->get(SettingsService::class)->set('domain', 'localhost');
        $page = $this->page(['seo' => ['ogImage' => '/uploads/x.jpg']]);
        $this->pages()->publish($page['id'], 'ru');
        self::assertStringContainsString('<meta property="og:image" content="https://localhost/uploads/x.jpg"/>', $this->html($page['url']));
        $this->pages();
        self::getContainer()->get(SeoRuleService::class)->create(['path' => $page['url'], 'ogImage' => '/uploads/rule.jpg']);
        $html = $this->html($page['url']);
        self::assertStringContainsString('<meta property="og:image" content="https://localhost/uploads/rule.jpg"/>', $html);
        self::assertStringNotContainsString('https://localhost/uploads/x.jpg', $html);
    }

    #[Test]
    public function itkSeoFallsBackToItsArgumentWhenThePageAndRuleHaveNoImage(): void
    {
        self::getContainer()->get(SettingsService::class)->set('domain', 'localhost');
        $page = $this->page();
        $this->pages()->publish($page['id'], 'ru');
        $context = ['page' => $this->pages()->getPublished($page['id'], 'ru')];
        $stack = self::getContainer()->get(RequestStack::class);
        $stack->push(Request::create($page['url']));
        try {
            $html = self::getContainer()->get(Environment::class)->createTemplate('{% set seo = itk_seo({ogImage: "/uploads/fallback.jpg"}) %}<meta property="og:image" content="{{ seo.ogImage }}"/>')->render($context);
        } finally {
            $stack->pop();
        }
        self::assertSame('<meta property="og:image" content="https://localhost/uploads/fallback.jpg"/>', $html);
    }

    #[Test]
    public function aDraftImageOnlyChangesPreviewUntilPublicationEvenWithAWarmCache(): void
    {
        self::getContainer()->get(SettingsService::class)->set('domain', 'localhost');
        $url = '/test-pc-probe-' . \random_int(5000, 9000) . '-none';
        $page = $this->page(['url' => $url, 'seo' => ['ogImage' => '/uploads/live.jpg']]);
        $this->pages()->publish($page['id'], 'ru');
        self::assertStringContainsString('https://localhost/uploads/live.jpg', $this->publicHtml($url));
        self::assertStringContainsString('https://localhost/uploads/live.jpg', $this->publicHtml($url));
        self::assertSame('HIT', $this->client->getResponse()->headers->get('X-ITK-Cache'));
        $this->pages()->saveDraft($page['id'], 'ru', ['seo' => ['ogImage' => '/uploads/draft.jpg']]);
        $preview = $this->html('/admin/preview/' . $page['id'] . '?locale=ru');
        self::assertStringContainsString('<meta property="og:image" content="https://localhost/uploads/draft.jpg"/>', $preview);
        $live = $this->publicHtml($url);
        self::assertStringContainsString('<meta property="og:image" content="https://localhost/uploads/live.jpg"/>', $live);
        self::assertStringNotContainsString('https://localhost/uploads/draft.jpg', $live);
        $this->pages()->publish($page['id'], 'ru');
        self::assertStringContainsString('<meta property="og:image" content="https://localhost/uploads/draft.jpg"/>', $this->publicHtml($url));
    }

    #[Test]
    public function aPartialSeoUpdateKeepsNoindexAndThePageOutOfTheSitemap(): void
    {
        self::getContainer()->get(SettingsService::class)->set('domain', 'localhost');
        $page = $this->page();
        $this->pages()->publish($page['id'], 'ru');
        self::assertStringContainsString('https://localhost' . $page['url'], $this->html('/sitemap.xml'));
        $this->pages()->update($page['id'], 'ru', ['seo' => ['robots' => 'noindex,follow']]);
        $this->pages()->update($page['id'], 'ru', ['seo' => ['title' => 'New search title']]);
        $this->pages()->publish($page['id'], 'ru');
        self::assertStringNotContainsString('https://localhost' . $page['url'], $this->html('/sitemap.xml'));
    }

    #[Test]
    public function mediaUsageFindsAnImageThatOnlyThePublishedSeoReferences(): void
    {
        $em = self::getContainer()->get(EntityManagerInterface::class);
        $file = new MediaFile('/uploads/media/test-page-seo-' . $this->suffix . '.jpg', 'SEO fixture.jpg', 'image/jpeg');
        $em->persist($file);
        $em->flush();
        $page = $this->page(['seo' => ['ogImage' => $file->path]]);
        $this->pages()->publish($page['id'], 'ru');
        $this->pages()->update($page['id'], 'ru', ['seo' => ['ogImage' => '']]);
        self::assertArrayNotHasKey('ogImage', $this->translation($page['id'])->draft['seo']);
        self::assertSame($file->path, $this->pages()->getPublished($page['id'], 'ru')['seo']['ogImage']);
        $usage = self::getContainer()->get(MediaService::class)->usage($file, Viewer::system());
        self::assertContains('/pages/' . $page['id'], \array_column($usage, 'to'));
    }

    #[Test]
    public function pageFieldsExposeTheImageAndRecommendedTextLengths(): void
    {
        $fields = [];
        foreach (Schema::pageFields() as $field) {
            $fields[$field->key()] = $field->toArray();
        }
        self::assertArrayHasKey('seo.ogImage', $fields);
        self::assertSame('text', $fields['seo.ogImage']['t']);
        self::assertArrayNotHasKey('max', $fields['seo.ogImage']);
        self::assertSame(70, $fields['seo.title']['max']);
        self::assertSame(160, $fields['seo.description']['max']);
    }

    #[Test]
    public function createNormalizesKnownScalarValuesAndUsesThePageTitleAsFallback(): void
    {
        $page = $this->page(['title' => 'Fallback title', 'seo' => ['description' => '  Description  ', 'ogImage' => ' /uploads/create.jpg ', 'canonical' => 12, 'robots' => false, 'unknown' => 'ignored']]);
        self::assertEquals(['title' => 'Fallback title', 'description' => 'Description', 'ogImage' => '/uploads/create.jpg', 'canonical' => '12'], $page['seo']);
        $saved = $this->pages()->update($page['id'], 'ru', ['seo' => ['title' => 42, 'description' => true]]);
        self::assertSame('42', $saved['seo']['title']);
        self::assertSame('1', $saved['seo']['description']);
        self::assertSame('/uploads/create.jpg', $saved['seo']['ogImage']);
    }

    #[Test]
    public function createValidatesSeoAfterTheHookWithoutPersistingAPage(): void
    {
        $title = 'Rejected SEO create ' . $this->suffix;
        $seen = [];
        $listener = static function (RecordCreating $event) use ($title, &$seen): void {
            if ('page' === $event->kind && $title === ($event->data['title'] ?? null)) {
                $seen[] = $event->data['seo'];
                $event->data['seo']['ogImage'] = 'javascript:hook-image';
            }
        };
        $events = self::getContainer()->get('event_dispatcher');
        $events->addListener(RecordCreating::class, $listener);
        try {
            try {
                $this->page(['title' => $title, 'seo' => ['description' => 'Sent description']]);
                self::fail('The image returned by the create hook must be validated');
            } catch (ContentException $e) {
                self::assertSame(422, $e->status());
                self::assertSame(I18n::t('content.page_og_image_invalid'), $e->getMessage());
            }
        } finally {
            $events->removeListener(RecordCreating::class, $listener);
        }
        self::assertSame([['description' => 'Sent description']], $seen);
        self::assertSame(0, (int) $this->connection->fetchOne("SELECT COUNT(*) FROM itk_page_translation WHERE draft ->> 'title' = ?", [$title]));
        self::assertTrue(self::getContainer()->get(EntityManagerInterface::class)->isOpen());
        self::assertSame('Accepted after rejection', $this->page(['title' => 'Accepted after rejection'])['title']);
    }
}
