<?php

declare(strict_types=1);

namespace Itk\Cms\KnowledgeBase;

use Doctrine\ORM\Tools\Event\GenerateSchemaEventArgs;

/** @internal */
final class KnowledgeBaseSchemaListener
{
    public function postGenerateSchema(GenerateSchemaEventArgs $event): void
    {
        $db = $event->getEntityManager()->getConnection();
        try {
            $count = KnowledgeBaseSchema::tableCount($db);
        } catch (\Throwable) {
            return;
        }
        // A partial installation is a real schema mismatch and must still be reported.
        if (0 !== $count) {
            return;
        }

        $schema = $event->getSchema();
        $editor = $schema->edit();
        foreach (['itk_kb_chunk', 'itk_kb_document'] as $name) {
            if ($schema->hasTable($name)) {
                $editor->dropTableByUnquotedName($name);
            }
        }
        $event->setSchema($editor->create());
    }
}
