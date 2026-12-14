<?php

declare(strict_types=1);

namespace Itk\Cms\Tests\Core;

use Doctrine\DBAL\Exception\NotNullConstraintViolationException;
use Doctrine\DBAL\Exception\UniqueConstraintViolationException;
use Doctrine\ORM\EntityManagerInterface;
use Itk\Cms\Logging\ScrubbedThrowable;
use Itk\Cms\Logging\SecretScrubProcessor;
use Monolog\Level;
use Monolog\LogRecord;
use PHPUnit\Framework\Attributes\Test;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;

/** @internal */
final class PostgresDetailScrubTest extends KernelTestCase
{
    #[Test]
    public function aUniqueViolationMessageHoldsDetailAndIsScrubbed(): void
    {
        $db = self::getContainer()->get(EntityManagerInterface::class)->getConnection();
        $db->executeStatement('CREATE TEMPORARY TABLE itk_scrub_probe (id integer PRIMARY KEY, email text NOT NULL UNIQUE, note text)');
        try {
            $db->executeStatement('INSERT INTO itk_scrub_probe (id, email) VALUES (?, ?)', [1, 'secret-mail@example.test']);
            try {
                $db->executeStatement('INSERT INTO itk_scrub_probe (id, email) VALUES (?, ?)', [2, 'secret-mail@example.test']);
                self::fail('The duplicate email must violate the unique constraint.');
            } catch (UniqueConstraintViolationException $e) {
                self::assertStringContainsString('DETAIL:', $e->getMessage(), 'The PostgreSQL driver message format changed: DETAIL is missing.');
                self::assertStringContainsString('secret-mail@example.test', $e->getMessage(), 'The PostgreSQL driver message format changed: the duplicate value is missing.');

                $safe = $this->scrubbedException($e);
                $previous = $safe->getPrevious();
                self::assertInstanceOf(\Throwable::class, $previous);

                foreach ([(string) $safe, $safe->getMessage(), $previous->getMessage()] as $text) {
                    self::assertStringNotContainsString('secret-mail@example.test', $text);
                    self::assertStringContainsString('SQLSTATE[23505]', $text);
                    self::assertStringContainsString('duplicate key value violates unique constraint', $text);
                }
            }
        } finally {
            $db->executeStatement('DROP TABLE IF EXISTS pg_temp.itk_scrub_probe');
        }
    }

    #[Test]
    public function aNotNullViolationMessageHoldsTheWholeRowAndIsScrubbed(): void
    {
        $db = self::getContainer()->get(EntityManagerInterface::class)->getConnection();
        $db->executeStatement('CREATE TEMPORARY TABLE itk_scrub_probe (id integer PRIMARY KEY, email text NOT NULL UNIQUE, note text)');
        try {
            try {
                $db->executeStatement('INSERT INTO itk_scrub_probe (id, email, note) VALUES (?, NULL, ?)', [1, 'secret-note-777']);
                self::fail('The null email must violate the not-null constraint.');
            } catch (NotNullConstraintViolationException $e) {
                self::assertStringContainsString('Failing row contains', $e->getMessage(), 'The PostgreSQL driver message format changed: the failing row is missing.');
                self::assertStringContainsString('secret-note-777', $e->getMessage(), 'The PostgreSQL driver message format changed: the note of the failing row is missing.');

                $safe = $this->scrubbedException($e);
                $previous = $safe->getPrevious();
                self::assertInstanceOf(\Throwable::class, $previous);

                foreach ([(string) $safe, $safe->getMessage(), $previous->getMessage()] as $text) {
                    self::assertStringNotContainsString('secret-note-777', $text);
                    self::assertStringContainsString('SQLSTATE[23502]', $text);
                }
            }
        } finally {
            $db->executeStatement('DROP TABLE IF EXISTS pg_temp.itk_scrub_probe');
        }
    }

    private function scrubbedException(\Throwable $e): ScrubbedThrowable
    {
        $record = (new SecretScrubProcessor())(new LogRecord(new \DateTimeImmutable(), 'test', Level::Error, 'm', ['exception' => $e]));
        $safe = $record->context['exception'];

        self::assertInstanceOf(ScrubbedThrowable::class, $safe);

        return $safe;
    }
}
