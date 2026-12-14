<?php

declare(strict_types=1);

namespace Itk\Cms\Request;

use Doctrine\DBAL\ArrayParameterType;
use Doctrine\DBAL\Types\Types;
use Doctrine\ORM\EntityManagerInterface;
use Itk\Cms\Content\ContentException;
use Itk\Cms\Entity\Request;
use Itk\Cms\I18n\I18n;

/**
 * Personal data lives both in requests and in the bell notifications about them.
 *
 * @internal
 */
final class RequestRetention
{
    private const BATCH = 200;

    public function __construct(private readonly EntityManagerInterface $em)
    {
    }

    /** @throws ContentException 404 */
    public function remove(int $id): void
    {
        $removed = $this->removeIds([$id]);
        $this->em->clear();
        // Throw after commit: a missing request must not close the entity manager.
        if (0 === $removed) {
            throw ContentException::notFound(I18n::t('http.request_not_found'));
        }
    }

    /** @return array{removed: int, kept: int} kept counts only requests older than the cut-off */
    public function prune(int $days, bool $dryRun = false): array
    {
        $db = $this->em->getConnection();
        $cutoff = new \DateTimeImmutable('-' . \max(1, $days) . ' days');
        $types = ['cutoff' => Types::DATETIME_IMMUTABLE];
        $params = ['cutoff' => $cutoff, 'failed' => Request::DELIVERY_FAILED, 'pending' => Request::DELIVERY_PENDING];
        $where = "r.created_at < :cutoff AND r.delivery <> :failed
            AND NOT EXISTS (SELECT 1 FROM itk_request_queue q WHERE q.request_id = r.id)
            AND NOT EXISTS (SELECT 1 FROM jsonb_each(CASE WHEN jsonb_typeof(r.channels) = 'object' THEN r.channels ELSE '{}'::jsonb END) c WHERE c.value->>'state' = :pending)";
        $countOld = static fn (): int => (int) $db->fetchOne('SELECT COUNT(*) FROM itk_request WHERE created_at < :cutoff', ['cutoff' => $cutoff], $types);

        if ($dryRun) {
            $would = (int) $db->fetchOne('SELECT COUNT(*) FROM itk_request r WHERE ' . $where, $params, $types);

            return ['removed' => $would, 'kept' => $countOld() - $would];
        }

        $removed = 0;
        $select = 'SELECT r.id FROM itk_request r WHERE ' . $where . ' ORDER BY r.id LIMIT ' . self::BATCH;
        while ([] !== $ids = $db->fetchFirstColumn($select, $params, $types)) {
            $removed += $this->removeIds($ids);
        }
        $kept = $countOld();
        $this->em->clear();

        return ['removed' => $removed, 'kept' => $kept];
    }

    /** @param list<int> $ids */
    private function removeIds(array $ids): int
    {
        return $this->em->wrapInTransaction(function () use ($ids): int {
            $db = $this->em->getConnection();
            $removed = $db->executeStatement('DELETE FROM itk_request WHERE id IN (?)', [$ids], [ArrayParameterType::INTEGER]);
            $db->executeStatement("DELETE FROM itk_notification WHERE payload->>'requestId' IN (?)", [\array_map('strval', $ids)], [ArrayParameterType::STRING]);

            return (int) $removed;
        });
    }
}
