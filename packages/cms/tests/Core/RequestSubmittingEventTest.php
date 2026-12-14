<?php

declare(strict_types=1);

namespace Itk\Cms\Tests\Core;

use Doctrine\DBAL\Connection;
use Doctrine\ORM\EntityManagerInterface;
use Itk\Cms\Content\ContentException;
use Itk\Cms\Event\RequestSubmitted;
use Itk\Cms\Event\RequestSubmitting;
use Itk\Cms\Extension\Registry;
use Itk\Cms\Tests\App\RecordingLogger;
use Itk\Cms\Tests\App\TestKernel;
use Itk\Cms\Tests\Core\Fixture\TransactionProbeChannel;
use PHPUnit\Framework\Attributes\Test;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\HttpKernel\KernelInterface;

final class RequestSubmittingEventTest extends WebTestCase
{
    private KernelBrowser $client;
    private string $ip;
    private string $marker;

    /** @param array<string, mixed> $options */
    protected static function createKernel(array $options = []): KernelInterface
    {
        return new TestKernel('test', true, itk: ['schema_file' => __DIR__ . '/Fixture/schema_forms_lane.php'], limitForms: true);
    }

    protected function setUp(): void
    {
        $this->client = self::createClient();
        $this->client->disableReboot();
        $this->ip = '2001:db8:' . \bin2hex(\random_bytes(2)) . ':' . \bin2hex(\random_bytes(2)) . '::1';
        $this->client->setServerParameter('REMOTE_ADDR', $this->ip);
        $this->marker = 'test-request-event-' . \bin2hex(\random_bytes(8));
    }

    #[Test]
    public function aListenerSeesFormInputDataAndMeta(): void
    {
        $this->inTransaction(function (): void {
            $seen = null;
            self::getContainer()->get('event_dispatcher')->addListener(RequestSubmitting::class, static function (RequestSubmitting $event) use (&$seen): void {
                $seen = $event;
            });

            $this->post(['phone' => ' +79000000001 ', 'token' => 'captcha-token', 'itk_key' => 'abcdefghijklmnop']);

            self::assertInstanceOf(RequestSubmitting::class, $seen);
            self::assertSame('lane_open', $seen->form);
            self::assertSame(' +79000000001 ', $seen->input['phone']);
            self::assertSame('captcha-token', $seen->input['token']);
            self::assertSame(['phone' => '+79000000001', 'note' => $this->marker], $seen->data);
            self::assertArrayNotHasKey('token', $seen->data);
            self::assertSame($this->ip, $seen->meta['ip']);
            self::assertNotEmpty($seen->meta['locale']);
            self::assertArrayNotHasKey('key', $seen->meta);
        });
    }

    #[Test]
    public function rejectGives422WithMessageAndErrors(): void
    {
        $this->inTransaction(function (Connection $db): void {
            $before = (int) $db->fetchOne("SELECT COUNT(*) FROM itk_notification WHERE type = 'request.new'");
            self::getContainer()->get('event_dispatcher')->addListener(RequestSubmitting::class, static function (RequestSubmitting $event): void {
                $event->reject('Captcha failed', ['token' => 'Bad token']);
            });

            self::assertSame(['success' => false, 'message' => 'Captcha failed', 'errors' => ['token' => 'Bad token']], $this->post(status: 422));
            self::assertSame(0, $this->requestCount($db));
            self::assertSame($before, (int) $db->fetchOne("SELECT COUNT(*) FROM itk_notification WHERE type = 'request.new'"));
        });
    }

    #[Test]
    public function rejectWithoutErrorsHasNoErrorsKey(): void
    {
        $this->inTransaction(function (Connection $db): void {
            self::getContainer()->get('event_dispatcher')->addListener(RequestSubmitting::class, static function (RequestSubmitting $event): void {
                $event->reject('No');
            });

            $body = $this->post(status: 422);
            self::assertSame('No', $body['message']);
            self::assertArrayNotHasKey('errors', $body);
            self::assertSame(0, $this->requestCount($db));
        });
    }

    #[Test]
    public function theFirstRejectWins(): void
    {
        $this->inTransaction(function (): void {
            self::getContainer()->get('event_dispatcher')->addListener(RequestSubmitting::class, static function (RequestSubmitting $event): void {
                $event->reject('First', ['token' => 'First error']);
                $event->reject('Second', ['phone' => 'Second error']);
            });

            self::assertSame(['success' => false, 'message' => 'First', 'errors' => ['token' => 'First error']], $this->post(status: 422));
        });
    }

    #[Test]
    public function aListenerExceptionAcceptsTheRequestAndLogsWithoutValues(): void
    {
        $this->inTransaction(function (Connection $db): void {
            $logger = $this->logger();
            $logger->records = [];
            self::getContainer()->get('event_dispatcher')->addListener(RequestSubmitting::class, static function (): never {
                throw new \RuntimeException('secret-phone-+79000000000');
            });

            self::assertSame(['success' => true], $this->post(['token' => '+79000000000']));
            self::assertSame(1, $this->requestCount($db));
            $this->assertSafeWarning($logger, 'ITK CMS: a RequestSubmitting listener failed; the request is accepted.');
        });
    }

    #[Test]
    public function aListenerThatThrowsAContentExceptionIsNotARejection(): void
    {
        $this->inTransaction(function (Connection $db): void {
            self::getContainer()->get('event_dispatcher')->addListener(RequestSubmitting::class, static function (): never {
                throw ContentException::invalid('x');
            });

            self::assertSame(['success' => true], $this->post());
            self::assertSame(1, $this->requestCount($db));
        });
    }

    #[Test]
    public function aRejectionSurvivesAListenerException(): void
    {
        $this->inTransaction(function (Connection $db): void {
            self::getContainer()->get('event_dispatcher')->addListener(RequestSubmitting::class, static function (RequestSubmitting $event): never {
                $event->reject('Rejected');
                throw new \RuntimeException('listener failed after rejection');
            });

            self::assertSame('Rejected', $this->post(status: 422)['message']);
            self::assertSame(0, $this->requestCount($db));
        });
    }

    #[Test]
    public function aRejectionMayHaveAnEmptyMessage(): void
    {
        $this->inTransaction(function (): void {
            self::getContainer()->get('event_dispatcher')->addListener(RequestSubmitting::class, static function (RequestSubmitting $event): void {
                $event->reject('');
            });

            self::assertSame(['success' => false, 'message' => ''], $this->post(status: 422));
        });
    }

    #[Test]
    public function theCaptchaTokenIsNotStored(): void
    {
        $this->inTransaction(function (Connection $db): void {
            $token = 'private-captcha-' . \bin2hex(\random_bytes(16));
            $this->post(['token' => $token]);
            $row = $db->fetchAssociative("SELECT *, data::text AS data_text FROM itk_request WHERE data ->> 'note' = ?", [$this->marker]);

            self::assertIsArray($row);
            self::assertStringNotContainsString($token, \json_encode($row, \JSON_THROW_ON_ERROR));
        });
    }

    #[Test]
    public function theEventIsNotDispatchedForAClosedFormHoneypotRateLimitOrFieldErrors(): void
    {
        $this->inTransaction(function (Connection $db): void {
            $calls = 0;
            self::getContainer()->get('event_dispatcher')->addListener(RequestSubmitting::class, static function () use (&$calls): void {
                ++$calls;
            });

            $this->post(form: 'lane_closed', status: 410);
            $this->post(['itk_hp' => 'bot']);
            $this->post(['phone' => ''], form: 'call', status: 422);
            for ($i = 0; $i < 7; ++$i) {
                $this->post(['itk_hp' => 'bot']);
            }
            $this->post(status: 429);

            self::assertSame(0, $calls);
            self::assertSame(0, $this->requestCount($db));
        });
    }

    #[Test]
    public function requestSubmittedGetsTheSavedRequestWithAnId(): void
    {
        $this->inTransaction(function (Connection $db): void {
            $seen = null;
            $calls = 0;
            $logger = $this->logger();
            $logger->records = [];
            self::getContainer()->get('event_dispatcher')->addListener(RequestSubmitted::class, static function (RequestSubmitted $event) use (&$seen, &$calls): never {
                $seen = $event;
                ++$calls;
                throw new \RuntimeException('secret-phone-+79000000000');
            });

            self::assertSame(['success' => true], $this->post(['token' => '+79000000000']));
            self::assertSame(1, $calls);
            self::assertInstanceOf(RequestSubmitted::class, $seen);
            self::assertNotNull($seen->request->id, 'The saved request has an id; the outer test transaction is still open.');
            self::assertSame('lane_open', $seen->request->form);
            self::assertSame($this->marker, $seen->request->data['note']);
            self::assertSame((int) $seen->request->id, (int) $db->fetchOne("SELECT id FROM itk_request WHERE data ->> 'note' = ?", [$this->marker]));
            $this->assertSafeWarning($logger, 'ITK CMS: a RequestSubmitted listener failed.');
        });
    }

    #[Test]
    public function theNotifierStillRunsInsideTheTransaction(): void
    {
        $this->inTransaction(function (Connection $db): void {
            TransactionProbeChannel::$connection = $db;
            TransactionProbeChannel::$active = null;
            TransactionProbeChannel::$level = null;
            $registry = self::getContainer()->get(Registry::class);
            $registry->notificationChannels(TransactionProbeChannel::class);
            $outerLevel = $db->getTransactionNestingLevel();

            try {
                $this->post();

                self::assertTrue(TransactionProbeChannel::$active);
                self::assertSame($outerLevel + 1, TransactionProbeChannel::$level, 'The channel runs inside the CMS transaction nested in the test transaction.');
            } finally {
                TransactionProbeChannel::$connection = null;
                TransactionProbeChannel::$active = null;
                TransactionProbeChannel::$level = null;
            }
        });
    }

    /** @param callable(Connection): void $test */
    private function inTransaction(callable $test): void
    {
        $db = self::getContainer()->get(Connection::class);
        $db->beginTransaction();

        try {
            $test($db);
        } finally {
            $db->rollBack();
            self::getContainer()->get(EntityManagerInterface::class)->clear();
        }
    }

    /**
     * @param array<string, mixed> $fields
     *
     * @return array<string, mixed>
     */
    private function post(array $fields = [], string $form = 'lane_open', int $status = 200): array
    {
        $this->client->request('POST', '/request/' . $form, $fields + ['phone' => '+79000000001', 'note' => $this->marker]);
        $response = $this->client->getResponse();
        $body = (string) $response->getContent();
        self::assertSame($status, $response->getStatusCode(), $body);

        return (array) \json_decode($body, true, flags: \JSON_THROW_ON_ERROR);
    }

    private function requestCount(Connection $db): int
    {
        return (int) $db->fetchOne("SELECT COUNT(*) FROM itk_request WHERE data ->> 'note' = ?", [$this->marker]);
    }

    private function logger(): RecordingLogger
    {
        $logger = self::getContainer()->get('logger');
        self::assertInstanceOf(RecordingLogger::class, $logger);

        return $logger;
    }

    private function assertSafeWarning(RecordingLogger $logger, string $message): void
    {
        self::assertContains(['level' => 'warning', 'message' => $message, 'context' => ['form' => 'lane_open', 'exceptionType' => \RuntimeException::class]], $logger->records);
        // DBAL debug records include SQL parameter types as non-backed enums.
        $records = $logger->records;
        \array_walk_recursive($records, static function (mixed &$value): void {
            if ($value instanceof \UnitEnum) {
                $value = $value->name;
            }
        });
        $logged = \json_encode($records, \JSON_THROW_ON_ERROR);
        foreach (['secret-phone', '+79000000000', $this->ip] as $value) {
            self::assertStringNotContainsString($value, $logged);
        }
    }
}
