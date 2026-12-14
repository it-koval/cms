<?php

declare(strict_types=1);

namespace Itk\Cms\Tests\Core;

use Doctrine\DBAL\Connection;
use Doctrine\DBAL\Platforms\AbstractPlatform;
use Doctrine\DBAL\Platforms\MySQLPlatform;
use Doctrine\DBAL\Platforms\PostgreSQLPlatform;
use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;
use Doctrine\Migrations\Exception\AbortMigration;
use Itk\Cms\KnowledgeBase\KnowledgeBaseSchema;
use Itk\Cms\Migrations\Version20261106100000;
use Itk\Cms\Migrations\Version20261214120000;
use Itk\Cms\Tests\App\RecordingLogger;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\TestCase;

/** A server without pgvector must still be able to migrate the site without the knowledge base. */
final class PgvectorMigrationTest extends TestCase
{
    private RecordingLogger $logger;

    /** @param class-string<AbstractMigration> $class */
    private function migration(
        string $class,
        string|false $version = false,
        int $tables = 0,
        bool $installed = false,
        bool $mayCreate = false,
        AbstractPlatform $platform = new PostgreSQLPlatform(),
    ): AbstractMigration {
        $db = $this->createStub(Connection::class);
        $db->method('getDatabasePlatform')->willReturn($platform);
        $db->method('fetchOne')->willReturnCallback(static fn (string $sql): int|string|false => match (true) {
            \str_contains($sql, 'pg_available_extension_versions') => (int) $mayCreate,
            \str_contains($sql, 'pg_available_extensions') => $version,
            \str_contains($sql, 'pg_extension') => $installed ? 1 : false,
            \str_contains($sql, 'to_regclass') => $tables,
            default => throw new \LogicException('Unexpected query in the knowledge base migration.'),
        });
        $this->logger = new RecordingLogger();

        return new $class($db, $this->logger);
    }

    /** @return array<int, string> */
    private function statements(AbstractMigration $migration): array
    {
        return \array_map(static fn ($q): string => $q->getStatement(), $migration->getSql());
    }

    #[Test]
    public function theOldMigrationNoLongerNeedsPgvector(): void
    {
        $migration = $this->migration(Version20261106100000::class);
        $migration->up(Schema::editor()->create());

        self::assertSame([], $migration->getSql());
    }

    #[Test]
    public function theOldMigrationRollsBackWithoutFailingOnMissingTables(): void
    {
        $migration = $this->migration(Version20261106100000::class);
        $migration->down(Schema::editor()->create());

        self::assertSame(['DROP TABLE IF EXISTS itk_kb_chunk', 'DROP TABLE IF EXISTS itk_kb_document'], $this->statements($migration));
    }

    /** @return iterable<string, array{string|false}> */
    public static function unusable(): iterable
    {
        yield 'extension not available on the server' => [false];
        yield 'pgvector 0.7' => ['0.7.4'];
    }

    #[Test]
    #[DataProvider('unusable')]
    public function withoutPgvectorTheNewMigrationSkipsTheTablesAndSaysHow(string|false $version): void
    {
        $migration = $this->migration(Version20261214120000::class, $version);
        $migration->up(Schema::editor()->create());

        self::assertSame([], $migration->getSql());
        $warnings = $this->logger->messages('warning');
        self::assertCount(1, $warnings);
        self::assertStringContainsString('php bin/console itk:knowledge-base:install', $warnings[0]);
        self::assertStringContainsString('https://github.com/pgvector/pgvector#installation', $warnings[0]);
    }

    #[Test]
    public function anExtensionThatTheUserMayNotEnableIsSkippedWithAnExplanation(): void
    {
        $migration = $this->migration(Version20261214120000::class, '0.8.1');
        $migration->up(Schema::editor()->create());

        self::assertSame([], $migration->getSql());
        $warnings = $this->logger->messages('warning');
        self::assertCount(1, $warnings);
        self::assertStringContainsString('CREATE EXTENSION vector', $warnings[0]);
        self::assertStringContainsString('php bin/console itk:knowledge-base:install', $warnings[0]);
    }

    #[Test]
    public function aUserWhoMayEnableTheExtensionGetsTheExtensionAndTheTables(): void
    {
        foreach ([false, true] as $installed) {
            $migration = $this->migration(Version20261214120000::class, '0.8.1', installed: $installed, mayCreate: !$installed);
            $migration->up(Schema::editor()->create());

            $sql = $this->statements($migration);
            self::assertSame(KnowledgeBaseSchema::statements(), $sql);
            self::assertSame('CREATE EXTENSION IF NOT EXISTS vector', $sql[0]);
            self::assertSame([], $this->logger->messages('warning'));
        }
    }

    #[Test]
    public function aSiteWithTheTablesAlreadyGetsNothing(): void
    {
        foreach ([2, 1] as $tables) {
            $migration = $this->migration(Version20261214120000::class, tables: $tables);
            $migration->up(Schema::editor()->create());
            $migration->down(Schema::editor()->create());

            self::assertSame([], $migration->getSql());
            self::assertSame([], $this->logger->messages('warning'));
        }
    }

    #[Test]
    public function aNonPostgresDatabaseIsRefused(): void
    {
        $this->expectException(AbortMigration::class);
        $this->expectExceptionMessage('only PostgreSQL 16');
        $this->migration(Version20261214120000::class, platform: new MySQLPlatform())->up(Schema::editor()->create());
    }
}
