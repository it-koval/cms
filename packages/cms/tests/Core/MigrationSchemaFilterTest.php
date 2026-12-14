<?php

declare(strict_types=1);

namespace Itk\Cms\Tests\Core;

use Doctrine\DBAL\Connection;
use Doctrine\DBAL\Platforms\PostgreSQLPlatform;
use Doctrine\DBAL\Schema\AbstractAsset;
use Doctrine\DBAL\Schema\Schema;
use Itk\Cms\Migrations\Version20261124090100;
use Itk\Cms\Migrations\Version20261124110000;
use Itk\Cms\Migrations\Version20261124110100;
use PHPUnit\Framework\Attributes\Test;
use Psr\Log\NullLogger;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;

/** Data migrations must still see their tables when schema_filter excludes the bundle. */
final class MigrationSchemaFilterTest extends KernelTestCase
{
    /** @param callable(Connection): void $test */
    private function withFilter(callable $test): void
    {
        self::bootKernel();
        $db = self::getContainer()->get(Connection::class);
        $config = $db->getConfiguration();
        $previous = $config->getSchemaAssetsFilter();
        $db->beginTransaction();
        $config->setSchemaAssetsFilter(static fn (mixed $asset): bool => !\str_starts_with(\strtolower($asset instanceof AbstractAsset ? $asset->getName() : (string) $asset), 'itk_'));
        try {
            $test($db);
        } finally {
            $config->setSchemaAssetsFilter($previous);
            $db->rollBack();
        }
    }

    #[Test]
    public function theFilterReallyHidesTheTables(): void
    {
        $this->withFilter(static function (Connection $db): void {
            $manager = $db->createSchemaManager();

            self::assertFalse($manager->introspectSchema()->hasTable('itk_setting'));
            self::assertFalse($manager->tablesExist(['itk_page']));
        });
    }

    #[Test]
    public function revokesPasswordLinksEvenWhenTheFilterHidesTable(): void
    {
        $this->withFilter(static function (Connection $db): void {
            $migration = new Version20261124110000($db, new NullLogger());

            $migration->up($db->createSchemaManager()->introspectSchema());

            self::assertSame(['UPDATE itk_password_reset SET used_at = CURRENT_TIMESTAMP WHERE used_at IS NULL'], \array_map(static fn ($query): string => $query->getStatement(), $migration->getSql()));
        });
    }

    #[Test]
    public function copiesSmtpSettingsEvenWhenTheFilterHidesTheTable(): void
    {
        $this->withFilter(static function (Connection $db): void {
            $migration = new Version20261124110100($db, new NullLogger());

            $migration->up($db->createSchemaManager()->introspectSchema());

            self::assertCount(2, $migration->getSql());
            foreach ($migration->getSql() as $query) {
                self::assertStringStartsWith('INSERT INTO itk_setting ', $query->getStatement());
            }
        });
    }

    #[Test]
    public function renamesALegacyCreatedAtEvenWhenTheFilterHidesTheTable(): void
    {
        $this->withFilter(static function (Connection $db): void {
            $db->executeStatement('ALTER TABLE itk_page RENAME COLUMN created_at TO createdat');
            $migration = new Version20261124090100($db, new NullLogger());

            $migration->up($db->createSchemaManager()->introspectSchema());

            self::assertSame(['ALTER TABLE itk_page RENAME COLUMN "createdat" TO created_at'], \array_map(static fn ($query): string => $query->getStatement(), $migration->getSql()));
        });
    }

    #[Test]
    public function aMissingTableIsStillASilentNoOp(): void
    {
        $db = $this->createStub(Connection::class);
        $db->method('getDatabasePlatform')->willReturn(new PostgreSQLPlatform());
        $db->method('fetchOne')->willReturn(null);
        foreach ([Version20261124110000::class, Version20261124110100::class] as $class) {
            $migration = new $class($db, new NullLogger());

            $migration->up(Schema::editor()->create());

            self::assertSame([], $migration->getSql());
        }
    }
}
