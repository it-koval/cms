<?php

declare(strict_types=1);

namespace Itk\Cms\Tests\Core;

use Doctrine\ORM\EntityManagerInterface;
use Itk\Cms\Content\ContentException;
use Itk\Cms\Content\RedirectService;
use Itk\Cms\Entity\Redirect;
use Itk\Cms\I18n\I18n;
use Itk\Cms\Repository\RedirectRepository;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;

/** @internal */
final class RedirectTargetTest extends KernelTestCase
{
    private RedirectService $redirects;
    /** @var list<string> */
    private array $ids = [];

    protected function setUp(): void
    {
        self::bootKernel();
        $this->redirects = self::getContainer()->get(RedirectService::class);
    }

    protected function tearDown(): void
    {
        try {
            foreach ($this->ids as $id) {
                $this->redirects->remove($id);
            }
        } finally {
            parent::tearDown();
        }
    }

    /** @return iterable<string, array{string}> */
    public static function safeTargets(): iterable
    {
        yield 'site path' => ['/test-new'];
        yield 'query and fragment' => ['/test-new?x=1#a'];
        yield 'http address' => ['http://example.com'];
        yield 'uppercase https' => ['HTTPS://Example.com/a?b=1'];
        yield 'international address' => ['https://пример.рф/путь'];
    }

    #[Test]
    #[DataProvider('safeTargets')]
    public function aSitePathAndAnHttpAddressAreAccepted(string $to): void
    {
        $redirect = $this->redirects->create('/test-from-' . \substr(\hash('sha256', $to), 0, 16), $to);
        $this->ids[] = $redirect->id;

        self::assertSame($to, $redirect->toPath);
    }

    /** @return iterable<string, array{string}> */
    public static function unsafeTargets(): iterable
    {
        yield 'javascript' => ['javascript:alert(1)'];
        yield 'mixed-case javascript' => ['JaVaScRiPt:alert(1)'];
        yield 'protocol-relative host' => ['//evil.example'];
        yield 'slash and backslash host' => ['/\\evil.example'];
        yield 'backslash host' => ['\\\\evil.example'];
        yield 'mail address' => ['mailto:a@b.example'];
        yield 'data address' => ['data:text/html,x'];
        yield 'ftp address' => ['ftp://example.com/a'];
        yield 'relative path' => ['test-relative'];
        yield 'missing host' => ['https://'];
        yield 'three slashes' => ['https:///a'];
        yield 'login in address' => ['https://user:pass@example.com/'];
        yield 'space in host' => ['https://exa mple.com'];
        yield 'spaces in path' => ['/test a b'];
        yield 'line break inside path' => ["/te\nst"];
        yield 'tab inside path' => ["/te\tst"];
    }

    #[Test]
    #[DataProvider('unsafeTargets')]
    public function unsafeOrBrokenTargetsAreRefused(string $to): void
    {
        $from = '/test-from-' . \substr(\hash('sha256', $to), 0, 16);
        $this->assertInvalid(
            function () use ($from, $to): void {
                $redirect = $this->redirects->create($from, $to);
                $this->ids[] = $redirect->id;
            },
            'to',
            I18n::t('content.redirect_to_invalid'),
        );

        self::assertNull(self::getContainer()->get(RedirectRepository::class)->findByFrom($from));
    }

    #[Test]
    public function theTargetIsTrimmed(): void
    {
        $redirect = $this->redirects->create('/test-from-trim', "  /test-new \n");
        $this->ids[] = $redirect->id;

        self::assertSame('/test-new', $redirect->toPath);
    }

    #[Test]
    public function anOldRowWithABadTargetCanChangeItsCodeButNotGetAnotherBadTarget(): void
    {
        $em = self::getContainer()->get(EntityManagerInterface::class);
        $redirect = new Redirect('/test-legacy-from', 'javascript:alert(1)', 301);
        $em->persist($redirect);
        $em->flush();
        $this->ids[] = $redirect->id;

        $changed = $this->redirects->update($redirect->id, ['code' => 302]);
        self::assertSame(302, $changed->code);
        self::assertSame('javascript:alert(1)', $changed->toPath);

        $this->assertInvalid(
            fn () => $this->redirects->update($redirect->id, ['to' => '//evil.example']),
            'to',
            I18n::t('content.redirect_to_invalid'),
        );
        self::assertSame('javascript:alert(1)', $redirect->toPath);

        $fixed = $this->redirects->update($redirect->id, ['to' => '/test-fixed']);
        self::assertSame('/test-fixed', $fixed->toPath);
        self::assertSame(302, $fixed->code);
    }

    #[Test]
    public function existingChecksStillWork(): void
    {
        $this->assertCreateInvalid('/test-empty', '', 301, 'to', I18n::t('content.redirect_to_required'));
        $this->assertCreateInvalid('/test-same', '/test-same', 301, 'to', I18n::t('content.redirect_same'));
        $this->assertCreateInvalid('/test-code', '/test-new', 303, 'code', I18n::t('content.redirect_code'));
        $this->assertCreateInvalid('/test-long', \str_repeat('a', Redirect::TO_MAX + 1), 301, 'to', I18n::t('content.redirect_address_too_long', ['max' => Redirect::TO_MAX]));
        $this->assertCreateInvalid('/test-code-before-target', 'javascript:alert(1)', 303, 'code', I18n::t('content.redirect_code'));
    }

    private function assertCreateInvalid(string $from, string $to, int $code, string $field, string $message): void
    {
        $this->assertInvalid(function () use ($from, $to, $code): void {
            $redirect = $this->redirects->create($from, $to, $code);
            $this->ids[] = $redirect->id;
        }, $field, $message);
    }

    private function assertInvalid(\Closure $write, string $field, string $message): void
    {
        try {
            $write();
            self::fail('An invalid redirect must not be saved.');
        } catch (ContentException $e) {
            self::assertSame(422, $e->status());
            self::assertSame($message, $e->details()[$field] ?? null);
        }
    }
}
