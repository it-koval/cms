<?php

declare(strict_types=1);

namespace Itk\Cms\Tests\Core;

use Doctrine\DBAL\Connection;
use Itk\Cms\Entity\Request;
use Itk\Cms\Event\RequestSubmitted;
use Itk\Cms\Event\RequestSubmitting;
use Itk\Cms\Request\RequestService;
use Itk\Cms\Schema\Field;
use Itk\Cms\Schema\SchemaLint;
use Itk\Cms\Schema\SchemaLoader;
use Itk\Cms\Tests\App\TestKernel;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\HttpKernel\KernelInterface;

final class RequestDuplicateTest extends WebTestCase
{
    private const KEY = 'abcdefghijklmnop';
    private const PHONE = '+7(900)000-00-11';

    private KernelBrowser $client;
    private Connection $connection;
    private string $marker;
    private string $address;

    /** @param array<string, mixed> $options */
    protected static function createKernel(array $options = []): KernelInterface
    {
        return new TestKernel('test', true, itk: ['schema_file' => __DIR__ . '/Fixture/schema_forms_lane.php'], limitForms: $options['limitForms'] ?? false);
    }

    #[Test]
    public function theSameKeyAndFieldsAreSavedOnce(): void
    {
        $this->begin();
        try {
            $this->post($this->fields());
            $this->post($this->fields());

            self::assertSame(1, $this->countRequests());
            $hash = $this->connection->fetchOne("SELECT submit_hash FROM itk_request WHERE data ->> 'note' = ?", [$this->marker]);
            self::assertIsString($hash);
            self::assertMatchesRegularExpression('/\A[a-f0-9]{64}\z/', $hash);
            $secret = (string) self::getContainer()->getParameter('kernel.secret');
            $canonical = \json_encode(['lane_open', self::KEY, \hash_hmac('sha256', $this->address, $secret), ['note' => $this->marker, 'phone' => self::PHONE]], \JSON_UNESCAPED_UNICODE | \JSON_UNESCAPED_SLASHES | \JSON_THROW_ON_ERROR);
            self::assertSame(\hash_hmac('sha256', $canonical, $secret), $hash);
        } finally {
            $this->connection->rollBack();
        }
    }

    #[Test]
    public function theKeyInTheBodyFieldWorksToo(): void
    {
        $this->begin();
        try {
            $fields = $this->fields() + ['itk_key' => self::KEY];
            $this->post($fields, null);
            $this->post($fields, null);
            self::assertSame(1, $this->countRequests());

            $fields = $this->fields();
            $fields['note'] .= '-header';
            $this->post($fields + ['itk_key' => 'body-key-abcdefghijkl']);
            $this->post($fields + ['itk_key' => 'other-body-abcdefghij']);
            self::assertSame(2, $this->countRequests());
            self::assertSame(1, (int) $this->connection->fetchOne("SELECT COUNT(*) FROM itk_request WHERE data ->> 'note' = ?", [$fields['note']]));
        } finally {
            $this->connection->rollBack();
        }
    }

    #[Test]
    public function anInvalidHeaderFallsBackToTheBodyKey(): void
    {
        $this->begin();
        try {
            $fields = $this->fields() + ['itk_key' => self::KEY];
            $this->post($fields, 'short');
            $this->post($fields, 'short');
            self::assertSame(1, $this->countRequests());
        } finally {
            $this->connection->rollBack();
        }
    }

    /** @return iterable<string, array{?string, array<string, mixed>}> */
    public static function invalidKeys(): iterable
    {
        yield 'no key' => [null, []];
        yield 'short' => ['short', []];
        yield 'too long' => [\str_repeat('a', 65), []];
        yield 'spaces' => ['bad key with spaces!!', []];
        yield 'array body field' => [null, ['itk_key' => ['x']]];
    }

    /** @param array<string, mixed> $extra */
    #[Test]
    #[DataProvider('invalidKeys')]
    public function aShortOrBadKeyIsIgnored(?string $header, array $extra): void
    {
        $this->begin();
        try {
            $fields = $this->fields() + $extra;
            $this->post($fields, $header);
            $this->post($fields, $header);
            self::assertSame(2, $this->countRequests());
            self::assertSame([null, null], $this->connection->fetchFirstColumn("SELECT submit_hash FROM itk_request WHERE data ->> 'note' = ? ORDER BY id", [$this->marker]));
        } finally {
            $this->connection->rollBack();
        }
    }

    /** @return iterable<string, array{string}> */
    public static function changedSubmissions(): iterable
    {
        foreach (['key', 'fields', 'form', 'address'] as $change) {
            yield $change => [$change];
        }
    }

    #[Test]
    #[DataProvider('changedSubmissions')]
    public function anotherKeyFieldsFormOrAddressMakesANewRequest(string $change): void
    {
        $this->begin();
        try {
            $this->post($this->fields());
            $fields = $this->fields();
            $key = self::KEY;
            $form = 'lane_open';
            $address = $this->address;
            if ('key' === $change) {
                $key = 'another-key-abcdefghijkl';
            } elseif ('fields' === $change) {
                $fields['note'] .= '-changed';
            } elseif ('form' === $change) {
                $form = 'call';
                $fields = ['phone' => self::PHONE, 'place' => $this->marker];
            } elseif ('address' === $change) {
                $address .= '1';
            }
            $this->post($fields, $key, $form, $address);
            self::assertSame(2, $this->countRequests());
        } finally {
            $this->connection->rollBack();
        }
    }

    #[Test]
    public function theSameFieldsInAnotherOrderAreTheSameRequest(): void
    {
        $this->begin();
        try {
            $this->post($this->fields());
            $this->post(['note' => '  ' . $this->marker . '  ', 'phone' => '  ' . self::PHONE . '  ']);
            self::assertSame(1, $this->countRequests());
        } finally {
            $this->connection->rollBack();
        }
    }

    #[Test]
    public function aRepeatAfterTheWindowIsANewRequest(): void
    {
        $this->begin();
        try {
            $this->post($this->fields());
            self::assertSame(1, $this->connection->executeStatement("UPDATE itk_request SET created_at = created_at - interval '25 hours' WHERE data ->> 'note' = ?", [$this->marker]));
            $this->post($this->fields());
            self::assertSame(2, $this->countRequests());
        } finally {
            $this->connection->rollBack();
        }
    }

    #[Test]
    public function withoutAnAddressHashNothingIsDeduplicated(): void
    {
        $this->begin();
        try {
            $requests = self::getContainer()->get(RequestService::class);
            $first = $requests->submit('lane_open', $this->fields(), ['key' => self::KEY]);
            $second = $requests->submit('lane_open', $this->fields(), ['key' => self::KEY]);
            self::assertNotNull($first->id);
            self::assertNotSame($first->id, $second->id);
            self::assertNull($first->ipHash);
            self::assertNull($second->ipHash);
            self::assertNull($first->submitHash);
            self::assertNull($second->submitHash);
            self::assertSame(2, $this->countRequests());
            self::assertSame([null, null], $this->connection->fetchFirstColumn("SELECT submit_hash FROM itk_request WHERE data ->> 'note' = ? ORDER BY id", [$this->marker]));
        } finally {
            $this->connection->rollBack();
        }
    }

    #[Test]
    public function aRepeatSpendsOneAttemptOfTheLimit(): void
    {
        $this->begin(true);
        try {
            for ($i = 0; $i < 10; ++$i) {
                $this->post($this->fields());
            }
            self::assertSame(1, $this->countRequests());
            $this->post($this->fields(), status: 429);
            self::assertSame(1, $this->countRequests());
        } finally {
            $this->connection->rollBack();
        }
    }

    #[Test]
    public function aRepeatDoesNotCallTheEventTheNotifierOrTheSubmittedEvent(): void
    {
        $this->begin();
        try {
            $submitting = 0;
            $submitted = 0;
            $events = self::getContainer()->get('event_dispatcher');
            $events->addListener(RequestSubmitting::class, static function () use (&$submitting): void {
                ++$submitting;
            });
            $events->addListener(RequestSubmitted::class, static function () use (&$submitted): void {
                ++$submitted;
            });
            $notificationsBefore = (int) $this->connection->fetchOne("SELECT COUNT(*) FROM itk_notification WHERE type = 'request.new'");

            $this->post($this->fields());
            $notifications = (int) $this->connection->fetchOne("SELECT COUNT(*) FROM itk_notification WHERE type = 'request.new'");
            self::assertSame(1, $submitting);
            self::assertSame(1, $submitted);
            self::assertSame($notificationsBefore + 1, $notifications);

            $this->post($this->fields());
            self::assertSame(1, $submitting);
            self::assertSame(1, $submitted);
            self::assertSame($notifications, (int) $this->connection->fetchOne("SELECT COUNT(*) FROM itk_notification WHERE type = 'request.new'"));
            self::assertSame(1, $this->countRequests());
        } finally {
            $this->connection->rollBack();
        }
    }

    #[Test]
    public function aRepeatWithAnAlreadyUsedCaptchaTokenAnswers200(): void
    {
        $this->begin();
        try {
            $seen = [];
            $calls = 0;
            self::getContainer()->get('event_dispatcher')->addListener(RequestSubmitting::class, static function (RequestSubmitting $event) use (&$seen, &$calls): void {
                ++$calls;
                $token = (string) ($event->input['token'] ?? '');
                if (isset($seen[$token])) {
                    $event->reject('Captcha token was already used');
                }
                $seen[$token] = true;
            });
            $fields = $this->fields() + ['token' => 't1'];
            $this->post($fields);
            $this->post($fields);
            $this->post(['token' => 't2'] + $fields);
            self::assertSame(1, $calls);
            self::assertSame(1, $this->countRequests());
        } finally {
            $this->connection->rollBack();
        }
    }

    #[Test]
    public function aRejectedRequestDoesNotTakeTheKey(): void
    {
        $this->begin();
        try {
            $calls = 0;
            self::getContainer()->get('event_dispatcher')->addListener(RequestSubmitting::class, static function (RequestSubmitting $event) use (&$calls): void {
                if (1 === ++$calls) {
                    $event->reject('Try again');
                }
            });
            $this->post($this->fields(), status: 422);
            self::assertSame(0, $this->countRequests());
            $this->post($this->fields());
            self::assertSame(2, $calls);
            self::assertSame(1, $this->countRequests());
        } finally {
            $this->connection->rollBack();
        }
    }

    #[Test]
    public function validationErrorsDoNotTakeTheKey(): void
    {
        $this->begin();
        try {
            $fields = ['place' => $this->marker];
            $this->post($fields, form: 'call', status: 422);
            self::assertSame(0, $this->countRequests());
            $this->post($fields + ['phone' => self::PHONE], form: 'call');
            self::assertSame(1, $this->countRequests());
        } finally {
            $this->connection->rollBack();
        }
    }

    #[Test]
    public function twoRacingSubmitsSaveOneRequest(): void
    {
        $this->begin();
        try {
            $requests = self::getContainer()->get(RequestService::class);
            $input = $this->fields();
            $meta = ['ip' => $this->address, 'key' => self::KEY];
            $entered = false;
            $inner = null;
            self::getContainer()->get('event_dispatcher')->addListener(RequestSubmitting::class, static function () use ($requests, $input, $meta, &$entered, &$inner): void {
                if ($entered) {
                    return;
                }
                $entered = true;
                $inner = $requests->submit('lane_open', $input, $meta);
            });

            $outer = $requests->submit('lane_open', $input, $meta);
            self::assertInstanceOf(Request::class, $inner);
            self::assertNotNull($inner->id);
            self::assertSame($inner->id, $outer->id, 'The second check under the lock must return the request saved by the nested submit.');
            self::assertSame(1, $this->countRequests());
        } finally {
            $this->connection->rollBack();
        }
    }

    #[Test]
    public function reservedFormFieldsProduceWarningsWithoutErrors(): void
    {
        self::bootKernel();
        $schema = self::getContainer()->get(SchemaLoader::class)->build();
        $form = $schema->form('lane_open');
        self::assertNotNull($form);
        $form->fields(Field::text('itk_hp', 'Honeypot')->max(32), Field::text('itk_key', 'Repeat key')->max(64));

        $report = self::getContainer()->get(SchemaLint::class)->run();
        self::assertSame([], $report['errors']);
        foreach (['itk_hp', 'itk_key'] as $field) {
            self::assertNotEmpty(\array_filter($report['warnings'], static fn (string $warning): bool => \str_contains($warning, 'lane_open') && \str_contains($warning, $field)), 'The reserved field ' . $field . ' must be reported as a warning.');
        }
    }

    private function begin(bool $limitForms = false): void
    {
        $this->client = self::createClient(['limitForms' => $limitForms]);
        $this->client->disableReboot();
        $this->connection = self::getContainer()->get(Connection::class);
        $this->marker = 'test-repeat-' . \bin2hex(\random_bytes(8));
        $this->address = '2001:db8:' . \bin2hex(\random_bytes(2)) . ':' . \bin2hex(\random_bytes(2)) . '::';
        $this->connection->beginTransaction();
    }

    /** @return array{phone: string, note: string} */
    private function fields(): array
    {
        return ['phone' => self::PHONE, 'note' => $this->marker];
    }

    /** @param array<string, mixed> $fields */
    private function post(array $fields, ?string $key = self::KEY, string $form = 'lane_open', ?string $address = null, int $status = 200): void
    {
        $server = ['REMOTE_ADDR' => $address ?? $this->address];
        if (null !== $key) {
            $server['HTTP_IDEMPOTENCY_KEY'] = $key;
        }
        $this->client->request('POST', '/request/' . $form, $fields, server: $server);
        self::assertResponseStatusCodeSame($status);
        if (200 === $status) {
            self::assertSame('{"success":true}', $this->client->getResponse()->getContent());
        }
    }

    private function countRequests(): int
    {
        return (int) $this->connection->fetchOne("SELECT COUNT(*) FROM itk_request WHERE data ->> 'note' LIKE ? OR data ->> 'place' = ?", [$this->marker . '%', $this->marker]);
    }
}
