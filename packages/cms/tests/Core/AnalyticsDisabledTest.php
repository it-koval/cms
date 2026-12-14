<?php

declare(strict_types=1);

namespace Itk\Cms\Tests\Core;

use Doctrine\ORM\EntityManagerInterface;
use Itk\Cms\Content\PageService;
use Itk\Cms\Content\SettingsService;
use Itk\Cms\Content\SitemapBuilder;
use Itk\Cms\Entity\User;
use Itk\Cms\IndexNow\IndexNowSite;
use Itk\Cms\IndexNow\IndexNowState;
use Itk\Cms\IndexNow\Model\PingIndexNow;
use Itk\Cms\IndexNow\PingIndexNowHandler;
use Itk\Cms\Tests\App\TestKernel;
use Itk\Cms\Tests\Core\Fixture\TemporarySettings;
use PHPUnit\Framework\Attributes\Test;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\Cache\Adapter\ArrayAdapter;
use Symfony\Component\Clock\MockClock;
use Symfony\Component\HttpClient\MockHttpClient;
use Symfony\Component\HttpKernel\KernelInterface;
use Symfony\Component\Messenger\Handler\Acknowledger;
use Symfony\Component\Messenger\Transport\InMemory\InMemoryTransport;
use Symfony\Component\Security\Core\Authentication\Token\UsernamePasswordToken;

/** Выключенная в конфигурации аналитика скрывает ключ IndexNow, не ставит публикации в очередь и подтверждает задания без HTTP; выключатель принимает bool из окружения. */
final class AnalyticsDisabledTest extends WebTestCase
{
    use TemporarySettings;

    /** @var list<string> */
    private array $ids = [];

    /** @param array<string, mixed> $options */
    protected static function createKernel(array $options = []): KernelInterface
    {
        return new TestKernel('test', true, null, '', ['http_client' => ['enabled' => true]], [], $options['itk'] ?? ['analytics' => ['enabled' => false]]);
    }

    protected function tearDown(): void
    {
        $c = self::getContainer();
        foreach (\array_reverse($this->ids) as $id) {
            try {
                $c->get(PageService::class)->remove($id);
            } catch (\Throwable) {
            }
        }
        if ([] !== $this->ids) {
            $c->get(EntityManagerInterface::class)->createQuery('DELETE FROM Itk\Cms\Entity\Revision r WHERE r.resourceId IN (:ids)')->setParameter('ids', $this->ids)->execute();
        }
        $this->transport()->reset();
        $this->restoreSettings();
        unset($_SERVER['ITK_TEST_ANALYTICS'], $_ENV['ITK_TEST_ANALYTICS']);
        parent::tearDown();
    }

    private function transport(): InMemoryTransport
    {
        $transport = self::getContainer()->get('messenger.transport.async');
        \assert($transport instanceof InMemoryTransport);

        return $transport;
    }

    /**
     * @param list<string> $paths
     *
     * @return list<?\Throwable> what each job was told: null is an ack
     */
    private function drain(PingIndexNowHandler $handler, array $paths): array
    {
        $outcomes = [];
        foreach ($paths as $i => $path) {
            $handler(new PingIndexNow($path), new Acknowledger(PingIndexNowHandler::class, static function (?\Throwable $e) use (&$outcomes, $i): void {
                $outcomes[$i] = $e;
            }));
        }
        $handler->flush(true);
        \ksort($outcomes);

        return \array_values($outcomes);
    }

    #[Test]
    public function theKeyFileIsMissingWhileTheToggleIsOn(): void
    {
        $client = static::createClient();
        $client->disableReboot();
        $this->setting('domain', 'keys.example.org');
        $this->setting('indexNow', true);
        $key = self::getContainer()->get(IndexNowSite::class)->key();

        $client->request('GET', '/' . $key . '.txt');

        self::assertResponseStatusCodeSame(404);
    }

    #[Test]
    public function theStateIsOffWhateverTheSettingsSay(): void
    {
        self::bootKernel();
        $this->setting('domain', 'keys.example.org');
        $this->setting('indexNow', true);

        self::assertSame(IndexNowState::Off, self::getContainer()->get(IndexNowSite::class)->state());
    }

    #[Test]
    public function publishingQueuesNothing(): void
    {
        self::bootKernel();
        $c = self::getContainer();
        $c->get('security.token_storage')->setToken(new UsernamePasswordToken(new User('test-an-disabled@example.com', 'Аналитика', 'admin'), 'itk_admin', []));
        $this->setting('domain', 'keys.example.org');
        $this->setting('indexNow', true);
        $this->transport()->reset();
        $pages = $c->get(PageService::class);
        $page = $pages->create(['template' => 'default', 'title' => 'Аналитика выключена', 'url' => '/test-an-disabled-queue']);
        $this->ids[] = $page['id'];

        $pages->publish($page['id']);

        self::assertSame([], $this->transport()->getSent());
    }

    #[Test]
    public function theHandlerAcknowledgesWithoutAnHttpRequest(): void
    {
        self::bootKernel();
        $this->setting('domain', 'keys.example.org');
        $this->setting('indexNow', true);
        $c = self::getContainer();
        $http = new MockHttpClient();
        $site = new IndexNowSite($c->get(SettingsService::class), $c->get(SitemapBuilder::class), new ArrayAdapter(), new MockClock(), 'handler-secret', $http, false);
        $handler = new PingIndexNowHandler($site, $http, 'https://engine.example.test/indexnow');

        self::assertSame([null], $this->drain($handler, ['/about']));
        self::assertSame(0, $http->getRequestsCount());
    }

    #[Test]
    public function anEmptyEnvironmentVariableMeansFalse(): void
    {
        $options = ['itk' => ['analytics' => ['enabled' => '%env(bool:default::ITK_TEST_ANALYTICS)%']]];
        $_SERVER['ITK_TEST_ANALYTICS'] = $_ENV['ITK_TEST_ANALYTICS'] = '';
        self::bootKernel($options);

        self::assertFalse(self::getContainer()->getParameter('itk_cms.analytics.enabled'));

        self::ensureKernelShutdown();
        $_SERVER['ITK_TEST_ANALYTICS'] = $_ENV['ITK_TEST_ANALYTICS'] = '1';
        self::bootKernel($options);

        self::assertTrue(self::getContainer()->getParameter('itk_cms.analytics.enabled'));
    }
}
