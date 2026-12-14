<?php

declare(strict_types=1);

namespace Itk\Cms\Migrations;

use Doctrine\DBAL\Platforms\PostgreSQLPlatform;
use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/** @internal */
final class Version20261214100000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'ITK CMS: itk_request.submit_hash (protection against a repeated submission of a form)';
    }

    public function up(Schema $schema): void
    {
        $platform = $this->connection->getDatabasePlatform();
        $this->abortIf(!$platform instanceof PostgreSQLPlatform, \sprintf('ITK CMS supports only PostgreSQL 16 and newer. DATABASE_URL points to a database of the type "%s".', $platform::class));

        $this->addSql('ALTER TABLE itk_request ADD COLUMN IF NOT EXISTS submit_hash VARCHAR(64) DEFAULT NULL');
        $this->addSql('CREATE INDEX IF NOT EXISTS itk_request_submit_hash_idx ON itk_request (submit_hash)');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('DROP INDEX IF EXISTS itk_request_submit_hash_idx');
        $this->addSql('ALTER TABLE itk_request DROP COLUMN IF EXISTS submit_hash');
    }
}
