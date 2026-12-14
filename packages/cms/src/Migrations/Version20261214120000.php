<?php

declare(strict_types=1);

namespace Itk\Cms\Migrations;

use Doctrine\DBAL\Platforms\PostgreSQLPlatform;
use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;
use Itk\Cms\KnowledgeBase\KnowledgeBaseSchema;

/** @internal */
final class Version20261214120000 extends AbstractMigration
{
    private const NO_PGVECTOR = 'ITK CMS: the knowledge base tables were not created because this PostgreSQL has no pgvector 0.8 or newer. The site works without them. To use the knowledge base, install pgvector (https://github.com/pgvector/pgvector#installation), then run: php bin/console itk:knowledge-base:install';
    private const NO_RIGHTS = 'ITK CMS: the knowledge base tables were not created because the extension vector is not enabled in this database and the database user may not enable it. The site works without them. To use the knowledge base, run CREATE EXTENSION vector as a superuser, then run: php bin/console itk:knowledge-base:install';

    public function getDescription(): string
    {
        return 'ITK CMS: knowledge base tables (itk_kb_document, itk_kb_chunk) where pgvector 0.8 or newer is available';
    }

    public function up(Schema $schema): void
    {
        $this->abortIf(!$this->connection->getDatabasePlatform() instanceof PostgreSQLPlatform, 'ITK CMS supports only PostgreSQL 16 and newer.');
        if (KnowledgeBaseSchema::tableCount($this->connection) > 0) {
            return;
        }

        $version = KnowledgeBaseSchema::serverVersion($this->connection);
        if (null === $version || \version_compare($version, KnowledgeBaseSchema::MIN_VERSION, '<')) {
            $this->warnIf(true, self::NO_PGVECTOR);

            return;
        }
        if (!KnowledgeBaseSchema::extensionInstalled($this->connection) && !KnowledgeBaseSchema::mayCreateExtension($this->connection)) {
            $this->warnIf(true, self::NO_RIGHTS);

            return;
        }

        foreach (KnowledgeBaseSchema::statements() as $sql) {
            $this->addSql($sql);
        }
    }

    public function down(Schema $schema): void
    {
        // The tables may come from Version20261106100000, so rolling this migration back must not drop them.
    }
}
