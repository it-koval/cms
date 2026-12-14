<?php

declare(strict_types=1);

namespace Itk\Cms\Tests\Core;

use Doctrine\DBAL\Connection;
use Doctrine\DBAL\Platforms\MySQLPlatform;
use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\Exception\AbortMigration;
use Doctrine\ORM\EntityManagerInterface;
use Itk\Cms\Migrations\Version20261214100000;
use PHPUnit\Framework\Attributes\Test;
use Psr\Log\NullLogger;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;

final class RequestSubmitHashMigrationTest extends KernelTestCase
{
    private const COLUMN = "SELECT data_type, character_maximum_length, is_nullable FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'itk_request' AND column_name = 'submit_hash'";
    private const INDEX = "SELECT indexdef FROM pg_indexes WHERE schemaname = current_schema() AND tablename = 'itk_request' AND indexname = 'itk_request_submit_hash_idx'";

    #[Test]
    public function upIsIdempotent(): void
    {
        $this->inTransaction(function (Connection $db): void {
            $db->executeStatement('DROP INDEX IF EXISTS itk_request_submit_hash_idx');
            $db->executeStatement('ALTER TABLE itk_request DROP COLUMN IF EXISTS submit_hash');
            $this->migrate($db);
            $this->migrate($db);

            self::assertSame(['character varying', 64, 'YES'], $db->fetchNumeric(self::COLUMN));
            $index = $db->fetchOne(self::INDEX);
            self::assertIsString($index);
            self::assertStringStartsWith('CREATE INDEX ', $index);
            self::assertStringEndsWith(' USING btree (submit_hash)', $index);
        });
    }

    #[Test]
    public function downRemovesTheColumnAndTheIndex(): void
    {
        $this->inTransaction(function (Connection $db): void {
            $this->migrate($db);
            $this->migrate($db, down: true);

            self::assertFalse($db->fetchOne(self::COLUMN));
            self::assertFalse($db->fetchOne(self::INDEX));
        });
    }

    #[Test]
    public function upRefusesAnotherPlatform(): void
    {
        $db = $this->createStub(Connection::class);
        $db->method('getDatabasePlatform')->willReturn(new MySQLPlatform());

        $this->expectException(AbortMigration::class);
        $this->expectExceptionMessage('only PostgreSQL 16');
        (new Version20261214100000($db, new NullLogger()))->up(new Schema());
    }

    private function migrate(Connection $db, bool $down = false): void
    {
        $migration = new Version20261214100000($db, new NullLogger());
        if ($down) {
            $migration->down(new Schema());
        } else {
            $migration->up(new Schema());
        }
        foreach ($migration->getSql() as $query) {
            $db->executeStatement($query->getStatement());
        }
    }

    private function inTransaction(callable $test): void
    {
        self::bootKernel();
        $em = self::getContainer()->get(EntityManagerInterface::class);
        $db = $em->getConnection();
        $db->beginTransaction();
        try {
            $test($db);
        } finally {
            $db->rollBack();
            $em->clear();
        }
    }
}
