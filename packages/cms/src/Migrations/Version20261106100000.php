<?php

declare(strict_types=1);

namespace Itk\Cms\Migrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * ITK CMS: the knowledge base (itk_kb_document, itk_kb_chunk) on pgvector.
 * Creation moved to Version20261214120000. This migration still owns the rollback.
 *
 * @internal
 */
final class Version20261106100000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'ITK CMS: knowledge base tables moved to Version20261214120000';
    }

    public function up(Schema $schema): void
    {
        // The knowledge base tables moved to Version20261214120000, which creates them only where pgvector is available.
        // A site that ran this migration before 0.7.0 already has them.
    }

    public function down(Schema $schema): void
    {
        $this->addSql('DROP TABLE IF EXISTS itk_kb_chunk');
        $this->addSql('DROP TABLE IF EXISTS itk_kb_document');
    }
}
