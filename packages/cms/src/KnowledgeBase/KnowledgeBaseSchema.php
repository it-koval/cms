<?php

declare(strict_types=1);

namespace Itk\Cms\KnowledgeBase;

use Doctrine\DBAL\Connection;

/** @internal */
final class KnowledgeBaseSchema
{
    public const MIN_VERSION = '0.8.0';

    /** How many of the two tables exist, independently of Doctrine's schema filter. */
    public static function tableCount(Connection $db): int
    {
        return (int) $db->fetchOne("SELECT (to_regclass('itk_kb_document') IS NOT NULL)::int + (to_regclass('itk_kb_chunk') IS NOT NULL)::int");
    }

    public static function tablesExist(Connection $db): bool
    {
        return 2 === self::tableCount($db);
    }

    /** Prefer the installed version, even when a newer version is available on the server. */
    public static function serverVersion(Connection $db): ?string
    {
        $version = $db->fetchOne("SELECT COALESCE(installed_version, default_version) FROM pg_available_extensions WHERE name = 'vector'");

        return \is_string($version) ? $version : null;
    }

    public static function extensionInstalled(Connection $db): bool
    {
        return false !== $db->fetchOne("SELECT 1 FROM pg_extension WHERE extname = 'vector'");
    }

    public static function mayCreateExtension(Connection $db): bool
    {
        return 1 === (int) $db->fetchOne("SELECT (r.rolsuper OR ((NOT v.superuser OR v.trusted) AND has_database_privilege(current_database(), 'CREATE')))::int
            FROM pg_roles r, pg_available_extension_versions v
            WHERE r.rolname = current_user AND v.name = 'vector' AND v.version = (SELECT default_version FROM pg_available_extensions WHERE name = 'vector')");
    }

    /**
     * The vector width 1536 matches Embedding\Space::DIMENSIONS.
     *
     * @return list<string>
     */
    public static function statements(): array
    {
        return [
            'CREATE EXTENSION IF NOT EXISTS vector',
            'CREATE TABLE itk_kb_document (id VARCHAR(64) NOT NULL, kind VARCHAR(8) NOT NULL, source_id VARCHAR(36) NOT NULL, locale VARCHAR(8) NOT NULL, resource_key VARCHAR(64) NOT NULL, title TEXT NOT NULL, url VARCHAR(255) DEFAULT NULL, space VARCHAR(120) NOT NULL, basis VARCHAR(40) NOT NULL, chunk_count INT NOT NULL, indexed_at TIMESTAMP(0) WITHOUT TIME ZONE NOT NULL, page_translation_id VARCHAR(36) DEFAULT NULL, item_id VARCHAR(36) DEFAULT NULL, PRIMARY KEY (id), CONSTRAINT itk_kb_document_one_source CHECK ((kind = \'page\' AND page_translation_id IS NOT NULL AND item_id IS NULL) OR (kind = \'item\' AND item_id IS NOT NULL AND page_translation_id IS NULL)))',
            'CREATE UNIQUE INDEX itk_kb_document_source ON itk_kb_document (kind, source_id, locale)',
            'CREATE INDEX IDX_1CED33C2D301871 ON itk_kb_document (page_translation_id)',
            'CREATE INDEX IDX_1CED33C126F525E ON itk_kb_document (item_id)',
            'CREATE TABLE itk_kb_chunk (ordinal SMALLINT NOT NULL, kind VARCHAR(8) NOT NULL, locale VARCHAR(8) NOT NULL, resource_key VARCHAR(64) NOT NULL, space VARCHAR(120) NOT NULL, section_id VARCHAR(36) DEFAULT NULL, section_type VARCHAR(64) DEFAULT NULL, field VARCHAR(255) NOT NULL, heading TEXT DEFAULT NULL, text TEXT NOT NULL, input_hash VARCHAR(64) NOT NULL, embedding vector(1536) NOT NULL, document_id VARCHAR(64) NOT NULL, PRIMARY KEY (document_id, ordinal))',
            'CREATE INDEX itk_kb_chunk_embedding_idx ON itk_kb_chunk USING hnsw (embedding vector_cosine_ops)',
            'CREATE INDEX itk_kb_chunk_reuse_idx ON itk_kb_chunk (space, input_hash)',
            'CREATE INDEX itk_kb_chunk_filter_idx ON itk_kb_chunk (space, locale, kind, resource_key)',
            'CREATE INDEX IDX_3B6D1D97C33F7837 ON itk_kb_chunk (document_id)',
            'ALTER TABLE itk_kb_document ADD CONSTRAINT FK_1CED33C2D301871 FOREIGN KEY (page_translation_id) REFERENCES itk_page_translation (id) ON DELETE CASCADE NOT DEFERRABLE',
            'ALTER TABLE itk_kb_document ADD CONSTRAINT FK_1CED33C126F525E FOREIGN KEY (item_id) REFERENCES itk_collection_item (id) ON DELETE CASCADE NOT DEFERRABLE',
            'ALTER TABLE itk_kb_chunk ADD CONSTRAINT FK_3B6D1D97C33F7837 FOREIGN KEY (document_id) REFERENCES itk_kb_document (id) ON DELETE CASCADE NOT DEFERRABLE',
        ];
    }
}
