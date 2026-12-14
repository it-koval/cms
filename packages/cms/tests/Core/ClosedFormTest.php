<?php

declare(strict_types=1);

namespace Itk\Cms\Tests\Core;

use Doctrine\DBAL\Connection;
use Doctrine\ORM\EntityManagerInterface;
use Itk\Cms\Content\SettingsService;
use Itk\Cms\Entity\Request;
use Itk\Cms\Health\MaxHealthCheck;
use Itk\Cms\Health\TelegramHealthCheck;
use Itk\Cms\Request\Max\MaxApiSender;
use Itk\Cms\Request\MaxNotifier;
use Itk\Cms\Request\RequestService;
use Itk\Cms\Request\TelegramNotifier;
use Itk\Cms\Schema\Schema;
use Itk\Cms\Tests\App\TestKernel;
use MaxMessenger\Bot\MaxApiClient;
use MaxMessenger\Bot\MaxApiConfig;
use PHPUnit\Framework\Attributes\Test;
use Psr\Log\NullLogger;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\EventDispatcher\EventDispatcher;
use Symfony\Component\HttpKernel\KernelInterface;
use Symfony\Component\Notifier\Bridge\Telegram\TelegramTransport;
use Symfony\Component\Notifier\Transport\TransportInterface;

final class ClosedFormTest extends WebTestCase
{
    /** @param array<string, mixed> $options */
    protected static function createKernel(array $options = []): KernelInterface
    {
        return new TestKernel('test', true, itk: [
            'schema_file' => __DIR__ . '/Fixture/schema_forms_lane.php',
            'main_locale' => 'ru',
            'locales' => ['ru' => ['name' => 'Русский'], 'kk' => ['name' => 'Қазақша'], 'en' => ['name' => 'English']], // i18n-ignore: configured language names
        ]);
    }

    private function client(): KernelBrowser
    {
        $client = self::createClient();
        $client->disableReboot();
        $client->setServerParameter('REMOTE_ADDR', '2001:db8:' . \bin2hex(\random_bytes(2)) . ':' . \bin2hex(\random_bytes(2)) . '::1');

        return $client;
    }

    #[Test]
    public function aClosedFormAnswers410(): void
    {
        $client = $this->client();
        $connection = self::getContainer()->get(Connection::class);
        $connection->beginTransaction();

        try {
            $client->request('POST', '/request/lane_closed', ['phone' => '+79000000001']);
            self::assertResponseStatusCodeSame(410);
            $body = \json_decode((string) $client->getResponse()->getContent(), true, flags: \JSON_THROW_ON_ERROR);
            self::assertIsArray($body);
            self::assertFalse($body['success']);
            self::assertNotEmpty($body['message']);

            self::getContainer()->get(SettingsService::class)->set('forms', false);
            $client->request('POST', '/request/lane_closed');
            self::assertResponseStatusCodeSame(410);
            $client->request('POST', '/request/lane_closed', ['phone' => ['invalid']]);
            self::assertResponseStatusCodeSame(410);
            self::assertSame(0, (int) $connection->fetchOne("SELECT COUNT(*) FROM itk_request WHERE form_key = 'lane_closed'"));
        } finally {
            $connection->rollBack();
        }
    }

    #[Test]
    public function aClosedFormAnswers410InRussianAndKazakh(): void
    {
        $client = $this->client();
        $connection = self::getContainer()->get(Connection::class);
        $connection->beginTransaction();

        try {
            foreach ([
                'ru' => 'Эта форма закрыта. Заявки больше не принимаются',
                'kk' => 'Бұл пішін жабылған. Өтінімдер енді қабылданбайды',
                'en' => 'This form is closed. Requests are no longer accepted',
            ] as $locale => $message) {
                $client->request('POST', '/request/lane_closed?locale=' . $locale, ['phone' => '+79000000001']);
                self::assertResponseStatusCodeSame(410);
                $body = \json_decode((string) $client->getResponse()->getContent(), true, flags: \JSON_THROW_ON_ERROR);
                self::assertIsArray($body);
                self::assertFalse($body['success']);
                self::assertSame($message, $body['message']);
            }
            self::assertSame(0, (int) $connection->fetchOne("SELECT COUNT(*) FROM itk_request WHERE form_key = 'lane_closed'"));
        } finally {
            $connection->rollBack();
        }
    }

    #[Test]
    public function aClosedFormStaysInTheSchemaAndTheExport(): void
    {
        self::bootKernel();
        $schema = self::getContainer()->get(Schema::class);
        self::assertArrayHasKey('lane_closed', $schema->forms());
        $closed = $schema->form('lane_closed');
        $open = $schema->form('lane_open');
        self::assertNotNull($closed);
        self::assertNotNull($open);
        self::assertTrue($closed->isClosed());
        self::assertFalse($open->isClosed());
        self::assertTrue($closed->toArray()['closed']);
        self::assertArrayNotHasKey('closed', $open->toArray());
        $forms = \array_column($schema->toAdminArray()['forms'], null, 'key');
        self::assertArrayHasKey('lane_closed', $forms);
        self::assertTrue($forms['lane_closed']['closed']);
        self::assertArrayNotHasKey('closed', $forms['lane_open']);
        self::assertContains('Lane closed', self::getContainer()->get(RequestService::class)->forms());
        self::assertSame($closed, $closed->closed(false));
        self::assertArrayNotHasKey('closed', $closed->toArray());
    }

    #[Test]
    public function honeypotOnAClosedFormStillAnswers200(): void
    {
        $client = $this->client();
        $connection = self::getContainer()->get(Connection::class);
        $connection->beginTransaction();

        try {
            $client->request('POST', '/request/lane_closed', ['phone' => '+79000000001', 'itk_hp' => 'x']);
            self::assertResponseStatusCodeSame(200);
            self::assertSame('{"success":true}', $client->getResponse()->getContent());
            self::assertSame(0, (int) $connection->fetchOne("SELECT COUNT(*) FROM itk_request WHERE form_key = 'lane_closed'"));
        } finally {
            $connection->rollBack();
        }
    }

    #[Test]
    public function closedFormsAreSkippedByTheMessengerHealthChecks(): void
    {
        self::bootKernel();
        $connection = self::getContainer()->get(Connection::class);
        $connection->beginTransaction();

        try {
            $schema = self::getContainer()->get(Schema::class);
            $settings = self::getContainer()->get(SettingsService::class);
            $settings->set('tgOn', true);
            $settings->set('tgRoutes', []);
            $settings->set('maxOn', true);
            $settings->set('maxRoutes', []);
            $events = new EventDispatcher();
            $telegram = new TelegramNotifier(
                $schema,
                $settings,
                new NullLogger(),
                static fn (): TransportInterface => new TelegramTransport('123456:test-token'),
                $events,
                true,
            );
            $config = new MaxApiConfig('server-health-secret');
            $sender = new MaxApiSender(static fn (): MaxApiClient => new MaxApiClient($config), static fn (): MaxApiConfig => $config, new NullLogger());
            $max = new MaxNotifier($schema, $settings, new NullLogger(), $sender, $events, true);

            self::assertTrue($telegram->isConnected());
            self::assertTrue($telegram->isActive());
            self::assertTrue($max->isConnected());
            self::assertTrue($max->isActive());
            foreach ([new TelegramHealthCheck($telegram, $settings, $schema), new MaxHealthCheck($max, $settings, $schema)] as $check) {
                $result = $check->check();
                self::assertSame('warn', $result->status, $check->name());
                self::assertStringContainsString('Lane open', $result->message, $check->name());
                self::assertStringNotContainsString('Lane closed', $result->message, $check->name());
            }
        } finally {
            $connection->rollBack();
            self::getContainer()->get(EntityManagerInterface::class)->clear();
        }
    }

    #[Test]
    public function aClosedFormDoesNotBreakResendOfItsOldRequest(): void
    {
        self::bootKernel();
        $em = self::getContainer()->get(EntityManagerInterface::class);
        $connection = $em->getConnection();
        $connection->beginTransaction();

        try {
            $settings = self::getContainer()->get(SettingsService::class);
            $settings->set('tgOn', false);
            $settings->set('maxOn', false);
            $request = new Request('lane_closed');
            $request->phone = '+79000000001';
            $request->data = ['phone' => $request->phone];
            $em->persist($request);
            $em->flush();
            self::assertNotNull($request->id);

            $result = self::getContainer()->get(RequestService::class)->resendResult($request->id);

            self::assertSame($request->id, $result['request']->id);
            self::assertSame('lane_closed', $result['request']->form);
            self::assertSame(1, (int) $connection->fetchOne("SELECT COUNT(*) FROM itk_request WHERE form_key = 'lane_closed'"));
        } finally {
            $connection->rollBack();
            $em->clear();
        }
    }
}
