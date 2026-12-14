<?php

declare(strict_types=1);

namespace Itk\Cms\Health;

use Doctrine\DBAL\Connection;
use Doctrine\DBAL\Exception\TableNotFoundException;
use Doctrine\Migrations\DependencyFactory;
use Doctrine\Migrations\Metadata\AvailableMigration;
use Doctrine\Migrations\Metadata\Storage\TableMetadataStorageConfiguration;
use Itk\Cms\I18n\I18n;
use Symfony\Component\DependencyInjection\Attribute\Autowire;

/** @internal */
final class MigrationsHealthCheck implements HealthCheckInterface
{
    public function __construct(
        #[Autowire(service: 'doctrine.migrations.dependency_factory')]
        private readonly DependencyFactory $migrations,
        private readonly Connection $db,
    ) {
    }

    public function name(): string
    {
        return I18n::t('ops.doctor_name_migrations');
    }

    /** Which migrations of the site and of the bundle the database has not run. The table of the versions is read by a plain query: a schema filter of the site that hides it from the schema tool must not make every migration «new». */
    public function check(): HealthResult
    {
        try {
            $storage = $this->migrations->getConfiguration()->getMetadataStorageConfiguration();
            $table = $storage instanceof TableMetadataStorageConfiguration ? $storage->getTableName() : 'doctrine_migration_versions';
            $column = $storage instanceof TableMetadataStorageConfiguration ? $storage->getVersionColumnName() : 'version';
            try {
                $executed = $this->db->fetchFirstColumn(\sprintf('SELECT %s FROM %s', $this->db->quoteSingleIdentifier($column), $this->db->quoteSingleIdentifier($table)));
            } catch (TableNotFoundException) {
                $executed = []; // not a migration has run
            }
            $available = \array_map(static fn (AvailableMigration $m): string => (string) $m->getVersion(), $this->migrations->getMigrationRepository()->getMigrations()->getItems());
            $new = \count(\array_diff($available, \array_map('strval', $executed)));
        } catch (\Throwable $e) {
            return HealthResult::fail(I18n::t('ops.doctor_migrations_unknown', ['error' => MessengerMonitor::scrub($e->getMessage())]));
        }

        return 0 === $new ? HealthResult::ok(I18n::t('ops.doctor_migrations_ok')) : HealthResult::fail(I18n::t('ops.doctor_migrations_pending', ['count' => $new]));
    }
}
