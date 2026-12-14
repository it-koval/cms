<?php

declare(strict_types=1);

namespace Itk\Cms\Tests\Core;

use Doctrine\ORM\EntityManagerInterface;
use Itk\Cms\Security\UserManager;
use Itk\Cms\Tests\App\TestKernel;
use PHPUnit\Framework\Attributes\Test;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\HttpKernel\KernelInterface;

final class AdminAnalyticsShellTest extends WebTestCase
{
    /** @param array<string, mixed> $options */
    protected static function createKernel(array $options = []): KernelInterface
    {
        return new TestKernel('test', false, itk: $options['itk'] ?? []);
    }

    protected function tearDown(): void
    {
        self::getContainer()->get(EntityManagerInterface::class)->createQuery('DELETE FROM Itk\Cms\Entity\User u WHERE u.email = :email')->setParameter('email', 'test-analytics-shell@example.com')->execute();
        parent::tearDown();
    }

    /** @return array<string, mixed> */
    private function shell(KernelBrowser $client): array
    {
        $client->loginUser(self::getContainer()->get(UserManager::class)->create('test-analytics-shell@example.com', 'Analytics shell', 'admin', 'password-for-test'), 'itk_admin');
        $client->request('GET', '/admin');
        self::assertResponseIsSuccessful();

        \preg_match('/window\.ITK_ADMIN = (\{.*\});<\/script>/', (string) $client->getResponse()->getContent(), $matches);
        self::assertNotEmpty($matches[1] ?? '');
        $config = \json_decode($matches[1], true, 512, \JSON_THROW_ON_ERROR);
        self::assertArrayHasKey('analytics', $config);

        return $config;
    }

    #[Test]
    public function theShellSaysAnalyticsIsOnByDefault(): void
    {
        $config = $this->shell(static::createClient());

        self::assertTrue($config['analytics']['enabled']);
    }

    #[Test]
    public function theShellSaysAnalyticsIsOffWhenTheConfigurationTurnsItOff(): void
    {
        $config = $this->shell(static::createClient(['itk' => ['analytics' => ['enabled' => false]]]));

        self::assertFalse($config['analytics']['enabled']);
    }
}
