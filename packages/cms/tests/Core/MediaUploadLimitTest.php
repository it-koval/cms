<?php

declare(strict_types=1);

namespace Itk\Cms\Tests\Core;

use Doctrine\ORM\EntityManagerInterface;
use Itk\Cms\Content\ContentException;
use Itk\Cms\I18n\I18n;
use Itk\Cms\Media\MediaService;
use Itk\Cms\Security\UserManager;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\HttpFoundation\File\UploadedFile;

final class MediaUploadLimitTest extends WebTestCase
{
    private KernelBrowser $client;
    private MediaService $media;
    private string $tmp;

    protected function setUp(): void
    {
        $this->client = static::createClient();
        $this->client->disableReboot();
        $this->media = self::getContainer()->get(MediaService::class);
        $this->tmp = \sys_get_temp_dir() . '/test-upload-limit-' . \bin2hex(\random_bytes(4));
        \file_put_contents($this->tmp, 'upload');
    }

    protected function tearDown(): void
    {
        @\unlink($this->tmp);
        self::getContainer()->get(EntityManagerInterface::class)->createQuery('DELETE FROM Itk\Cms\Entity\User u WHERE u.email = :email')->setParameter('email', 'test-upload-limit@example.com')->execute();
        parent::tearDown();
    }

    #[Test]
    public function anIniSizeErrorIsA413WithTheServerLimit(): void
    {
        $this->assertServerLimit($this->failure(new UploadedFile($this->tmp, 'big.jpg', null, \UPLOAD_ERR_INI_SIZE, true)));
    }

    #[Test]
    public function aFormSizeErrorIsA413Too(): void
    {
        $this->assertServerLimit($this->failure(new UploadedFile($this->tmp, 'big.jpg', null, \UPLOAD_ERR_FORM_SIZE, true)));
    }

    /** @return iterable<string, array{int}> */
    public static function otherUploadErrors(): iterable
    {
        yield 'partial' => [\UPLOAD_ERR_PARTIAL];
        yield 'no file' => [\UPLOAD_ERR_NO_FILE];
        yield 'cannot write' => [\UPLOAD_ERR_CANT_WRITE];
        yield 'no temporary directory' => [\UPLOAD_ERR_NO_TMP_DIR];
        yield 'extension' => [\UPLOAD_ERR_EXTENSION];
    }

    #[Test]
    #[DataProvider('otherUploadErrors')]
    public function otherUploadErrorsKeepTheOldMessage(int $error): void
    {
        $failure = $this->failure(new UploadedFile($this->tmp, 'big.jpg', null, $error, true));

        self::assertSame(422, $failure->status());
        self::assertSame(I18n::t('http.media_no_upload'), $failure->getMessage());
    }

    #[Test]
    public function noFileAndABodyAbovePostMaxSizeIsA413(): void
    {
        $this->requirePostLimit();
        $this->assertServerLimit($this->failure(null, \PHP_INT_MAX));
    }

    #[Test]
    public function noFileAndASmallBodyKeepsTheOldMessage(): void
    {
        $failure = $this->failure(null, 10);

        self::assertSame(422, $failure->status());
        self::assertSame(I18n::t('http.media_no_upload'), $failure->getMessage());
    }

    #[Test]
    public function theControllerPassesTheContentLength(): void
    {
        $this->requirePostLimit();
        $this->client->loginUser(self::getContainer()->get(UserManager::class)->create('test-upload-limit@example.com', 'Upload limit', 'admin', 'password-for-test'), 'itk_admin');
        $this->client->request('GET', '/admin');
        \preg_match('/"csrf":"([a-f0-9]+)"/', (string) $this->client->getResponse()->getContent(), $matches);
        self::assertNotEmpty($matches[1] ?? '');
        $csrf = $matches[1];

        $this->client->request('POST', '/admin/api/media', [], [], ['HTTP_X_CSRF_TOKEN' => $csrf, 'CONTENT_LENGTH' => (string) \PHP_INT_MAX]);
        self::assertResponseStatusCodeSame(413);

        $this->client->request('POST', '/admin/api/media', [], [], ['HTTP_X_CSRF_TOKEN' => $csrf]);
        self::assertResponseStatusCodeSame(422);
    }

    #[Test]
    public function theEffectiveLimitIsTheSmallestOfTheThree(): void
    {
        $limit = MediaService::uploadLimit(10);
        $limits = [10 * 1048576, ...self::phpLimits()];

        self::assertGreaterThan(0, $limit);
        foreach ($limits as $maximum) {
            self::assertLessThanOrEqual($maximum, $limit);
        }
        self::assertSame(\min($limits), $limit);
    }

    private function failure(?UploadedFile $file, int $contentLength = 0): ContentException
    {
        try {
            $this->media->upload($file, null, $contentLength);
        } catch (ContentException $error) {
            return $error;
        }

        self::fail('An invalid upload must fail');
    }

    private function assertServerLimit(ContentException $error): void
    {
        self::assertSame(413, $error->status());
        self::assertNotSame(I18n::t('http.media_no_upload'), $error->getMessage());
        $limits = self::phpLimits();
        if ([] !== $limits) {
            $size = \number_format(\floor(\min($limits) / 1048576 * 10) / 10, 1, '.', '');
            $size = \str_ends_with($size, '.0') ? \substr($size, 0, -2) : $size;
            self::assertSame(I18n::t('http.media_too_big_server', ['max' => $size]), $error->getMessage());
            self::assertStringContainsString('(' . $size . ' ', $error->getMessage());
        }
    }

    private function requirePostLimit(): void
    {
        if (self::iniBytes('post_max_size') <= 0) {
            self::markTestSkipped('post_max_size has no limit');
        }
    }

    /** @return list<int> */
    private static function phpLimits(): array
    {
        return \array_values(\array_filter([self::iniBytes('upload_max_filesize'), self::iniBytes('post_max_size')], static fn (int $bytes): bool => $bytes > 0));
    }

    private static function iniBytes(string $name): int
    {
        $value = \trim((string) \ini_get($name));
        $number = (int) $value;
        if ('' === $value || $number <= 0) {
            return 0;
        }

        return $number * match (\strtolower(\substr($value, -1))) {
            'g' => 1024 ** 3,
            'm' => 1024 ** 2,
            'k' => 1024,
            default => 1,
        };
    }
}
