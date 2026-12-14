<?php

declare(strict_types=1);

namespace Itk\Cms\Tests\Core;

use Doctrine\ORM\EntityManagerInterface;
use Itk\Cms\Media\MediaService;
use Itk\Cms\Security\UserManager;
use PHPUnit\Framework\Attributes\Test;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;

final class AdminUploadLimitShellTest extends WebTestCase
{
    protected function tearDown(): void
    {
        self::getContainer()->get(EntityManagerInterface::class)->createQuery('DELETE FROM Itk\Cms\Entity\User u WHERE u.email = :email')->setParameter('email', 'test-upload-shell@example.com')->execute();
        parent::tearDown();
    }

    private function shell(): string
    {
        $client = static::createClient();
        $client->loginUser(self::getContainer()->get(UserManager::class)->create('test-upload-shell@example.com', 'Upload shell', 'admin', 'password-for-test'), 'itk_admin');
        $client->request('GET', '/admin');

        return (string) $client->getResponse()->getContent();
    }

    #[Test]
    public function theShellHandsOverTheUploadLimit(): void
    {
        \preg_match('/window\.ITK_ADMIN = (\{.*\});<\/script>/', $this->shell(), $matches);
        self::assertNotEmpty($matches[1] ?? '');
        $config = \json_decode($matches[1], true, 512, \JSON_THROW_ON_ERROR);

        self::assertArrayHasKey('upload', $config);
        self::assertIsInt($config['upload']['maxBytes']);
        self::assertGreaterThan(0, $config['upload']['maxBytes']);
        self::assertSame(MediaService::uploadLimit((int) self::getContainer()->getParameter('itk_cms.max_upload_mb')), $config['upload']['maxBytes']);
    }

    #[Test]
    public function theUploadKeyStandsAfterTheTheme(): void
    {
        $html = $this->shell();
        $theme = \strpos($html, '"theme":');
        $upload = \strpos($html, '"upload":');

        self::assertNotFalse($theme);
        self::assertNotFalse($upload);
        self::assertGreaterThan($theme, $upload);
    }
}
