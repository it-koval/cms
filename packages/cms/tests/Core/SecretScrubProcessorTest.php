<?php

declare(strict_types=1);

namespace Itk\Cms\Tests\Core;

use Itk\Cms\Logging\ScrubbedThrowable;
use Itk\Cms\Logging\SecretScrubProcessor;
use Monolog\Formatter\LineFormatter;
use Monolog\Level;
use Monolog\LogRecord;
use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\TestCase;

/** Токен Telegram-бота не попадает в журнал: ни из текста, ни из контекста, ни из исключения (и его предыдущих исключений). */
final class SecretScrubProcessorTest extends TestCase
{
    private const TOKEN = 'bot123456:AAFakeToken_x-y';

    /**
     * @param array<string, mixed> $context
     * @param array<string, mixed> $extra
     */
    private function process(array $context, string $message = 'ошибка', array $extra = []): LogRecord
    {
        return (new SecretScrubProcessor())(new LogRecord(new \DateTimeImmutable(), 'app', Level::Error, $message, $context, extra: $extra));
    }

    private function line(LogRecord $record): string
    {
        return (new LineFormatter(null, null, true, true))->format($record);
    }

    #[Test]
    public function aTokenInTheMessageAndInStringContextIsHidden(): void
    {
        $record = $this->process(['url' => 'https://api.telegram.org/' . self::TOKEN . '/sendMessage', 'nested' => ['x' => self::TOKEN]], 'POST ' . self::TOKEN);

        self::assertStringNotContainsString('AAFakeToken', $this->line($record));
        self::assertSame('POST bot***', $record->message);
    }

    #[Test]
    public function aTokenInTheMessageOfAnExceptionIsHidden(): void
    {
        $e = new \RuntimeException('Could not resolve host for "https://api.telegram.org/' . self::TOKEN . '/sendMessage"', 7);

        $record = $this->process(['exception' => $e]);
        $line = $this->line($record);

        self::assertStringNotContainsString('AAFakeToken', $line);
        self::assertStringContainsString('bot***', $line);
        self::assertStringContainsString(\RuntimeException::class, $line, 'the class of the exception is still there');
        self::assertInstanceOf(ScrubbedThrowable::class, $record->context['exception']);
        self::assertSame(7, $record->context['exception']->getCode());
        self::assertSame(\RuntimeException::class, $record->context['exception']->originalClass());
        self::assertSame(__FILE__, $record->context['exception']->getFile());
        self::assertStringNotContainsString('AAFakeToken', (string) $record->context['exception']);
    }

    #[Test]
    public function aTokenInAPreviousExceptionIsHidden(): void
    {
        $inner = new \RuntimeException('GET https://api.telegram.org/' . self::TOKEN . '/getMe failed');
        $outer = new \LogicException('Не удалось отправить заявку', 0, new \DomainException('middle', 0, $inner));

        $record = $this->process(['exception' => $outer, 'again' => ['deep' => $outer]]);
        $line = $this->line($record);

        self::assertStringNotContainsString('AAFakeToken', $line);
        self::assertStringContainsString('Не удалось отправить заявку', $line);
        self::assertStringContainsString('middle', $line);
        self::assertStringContainsString('bot***', $line);
        $e = $record->context['exception'];
        self::assertInstanceOf(\Throwable::class, $e->getPrevious());
        self::assertStringNotContainsString('AAFakeToken', (string) $e->getPrevious()?->getPrevious()?->getMessage());
    }

    #[Test]
    public function encodedTokensAndDsnCredentialsAreHiddenAtAllBoundaries(): void
    {
        $text = 'GET https://api.telegram.org/bot123456%3aAAFakeToken_x-y/getMe smtp://fixture-user:fixture-password@example.test';
        $record = $this->process(['exception' => new \RuntimeException($text), 'nested' => [$text]], $text, ['transport' => $text]);
        foreach ([$this->line($record), \Itk\Cms\Health\MessengerMonitor::scrub($text), \Itk\Cms\Request\TelegramConnection::scrub($text)] as $safe) {
            self::assertStringNotContainsString('AAFakeToken', $safe);
            self::assertStringNotContainsString('fixture-password', $safe);
            self::assertStringContainsString('bot***', $safe);
        }
        self::assertInstanceOf(ScrubbedThrowable::class, $record->context['exception']);
    }

    #[Test]
    public function knownSecretRepresentationsUseTheSamePolicy(): void
    {
        $token = 'fixture:Token/with space+plus';
        $variants = [$token, \rawurlencode($token), \urlencode($token), \base64_encode($token), \substr(\json_encode($token), 1, -1), \str_replace('%3A', '%3a', \rawurlencode($token))];
        foreach ($variants as $variant) {
            self::assertSame('error ***', \Itk\Cms\Request\TelegramConnection::scrub('error ' . $variant, [$token]));
        }
    }

    #[Test]
    public function anExceptionWithoutASecretIsLeftAsItIs(): void
    {
        $e = new \InvalidArgumentException('ничего секретного');

        self::assertSame($e, $this->process(['exception' => $e])->context['exception']);
    }

    #[Test]
    public function aDetailBlockIsCutFromTheMessage(): void
    {
        $text = "SQLSTATE[23505]: Unique violation: 7 ERROR:  duplicate key value violates unique constraint \"uniq_email\"\nDETAIL:  Key (email)=(secret@example.test) already exists.";

        $safe = \Itk\Cms\Logging\SecretScrubber::scrub($text);

        self::assertStringContainsString('SQLSTATE[23505]', $safe);
        self::assertStringContainsString('duplicate key value violates unique constraint "uniq_email"', $safe);
        self::assertStringContainsString('DETAIL:  ***', $safe);
        self::assertStringNotContainsString('secret@example.test', $safe);
    }

    #[Test]
    public function aDetailWithALineBreakAndAFakeHintIsCutToTheEnd(): void
    {
        $safe = \Itk\Cms\Logging\SecretScrubber::scrub("ERROR: duplicate key\nDETAIL:  Key (email)=(a\nHINT: b\nCONTEXT: c) already exists.");

        self::assertSame("ERROR: duplicate key\nDETAIL:  ***", $safe);
        self::assertStringNotContainsString('HINT: b', $safe);
        self::assertStringNotContainsString('CONTEXT: c', $safe);
    }

    #[Test]
    public function failingRowAndPartitionKeyAreCutWithoutALabel(): void
    {
        self::assertSame(
            'null value in column "x" violates not-null constraint Failing row contains ***',
            \Itk\Cms\Logging\SecretScrubber::scrub('null value in column "x" violates not-null constraint Failing row contains (1, null, secret-note-777).'),
        );
        self::assertSame(
            'Partition key of the failing row contains ***',
            \Itk\Cms\Logging\SecretScrubber::scrub('Partition key of the failing row contains (a)=(secret-key-9)'),
        );
        self::assertSame('Key ***', \Itk\Cms\Logging\SecretScrubber::scrub('Key (email)=(secret@example.test) already exists'));
    }

    #[Test]
    public function aMessageWithoutDetailIsUnchanged(): void
    {
        foreach (['Key (Ctrl) is pressed', 'Detail: lower case', 'a DETAIL: in the middle', ''] as $text) {
            self::assertSame($text, \Itk\Cms\Logging\SecretScrubber::scrub($text));
        }
        $safe = \Itk\Cms\Logging\SecretScrubber::scrub("ERROR: duplicate key\nDETAIL:  Key (email)=(secret@example.test) already exists.");

        self::assertSame($safe, \Itk\Cms\Logging\SecretScrubber::scrub($safe));
    }

    #[Test]
    public function aDetailInAnExceptionAndItsPreviousIsHidden(): void
    {
        $inner = new \PDOException("SQLSTATE[23502]: Not null violation: 7 ERROR:  null value in column \"email\"\nDETAIL:  Failing row contains (1, null, secret-note-777).");
        $e = new \RuntimeException('outer', 0, $inner);

        $record = $this->process(['exception' => $e]);
        $safe = $record->context['exception'];

        self::assertInstanceOf(ScrubbedThrowable::class, $safe);
        $previous = $safe->getPrevious();
        self::assertInstanceOf(ScrubbedThrowable::class, $previous);
        self::assertStringNotContainsString('secret-note-777', (string) $safe);
        self::assertStringNotContainsString('secret-note-777', $previous->getMessage());
        foreach ([\RuntimeException::class, 'outer', \PDOException::class, 'SQLSTATE[23502]', ' in ' . __FILE__ . ':' . $inner->getLine(), ' in ' . __FILE__ . ':' . $e->getLine(), 'Next'] as $part) {
            self::assertStringContainsString($part, (string) $safe);
        }
        self::assertStringNotContainsString('Stack trace', (string) $safe);
    }

    #[Test]
    public function aDetailInTheMessageAndContextIsHidden(): void
    {
        $text = "SQLSTATE[23502]: Not null violation: 7 ERROR:  null value in column \"email\"\nDETAIL:  Failing row contains (1, null, secret-note-777).";

        $record = $this->process(['nested' => ['message' => $text]], $text);

        self::assertStringNotContainsString('secret-note-777', $record->message);
        self::assertStringNotContainsString('secret-note-777', $record->context['nested']['message']);
        self::assertStringNotContainsString('secret-note-777', $this->line($record));
        self::assertStringContainsString('SQLSTATE[23502]', $record->message);
        self::assertStringContainsString('DETAIL:  ***', $record->message);
        self::assertSame($record->message, $record->context['nested']['message']);
    }
}
