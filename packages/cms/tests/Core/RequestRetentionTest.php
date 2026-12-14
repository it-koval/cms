<?php

declare(strict_types=1);

namespace Itk\Cms\Tests\Core;

use Doctrine\DBAL\Connection;
use Doctrine\ORM\EntityManagerInterface;
use Itk\Cms\Content\ContentException;
use Itk\Cms\Entity\Request;
use Itk\Cms\I18n\I18n;
use Itk\Cms\Request\RequestRetention;
use Itk\Cms\Security\UserManager;
use PHPUnit\Framework\Attributes\Test;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;

final class RequestRetentionTest extends KernelTestCase
{
    private Connection $db;
    private EntityManagerInterface $em;
    private RequestRetention $retention;
    private string $form;

    protected function setUp(): void
    {
        self::bootKernel();
        $this->em = self::getContainer()->get(EntityManagerInterface::class);
        $this->db = $this->em->getConnection();
        $this->db->beginTransaction();
        $this->form = 'ret-test-' . \bin2hex(\random_bytes(6));
        $this->retention = self::getContainer()->get(RequestRetention::class);
    }

    protected function tearDown(): void
    {
        $this->db->rollBack();
        parent::tearDown();
    }

    #[Test]
    public function removeErasesTheRequestItsQueueAndItsBellNotifications(): void
    {
        $a = $this->request();
        $b = $this->request();
        $this->queue($a);
        $notification = $this->notify($a);
        foreach (['telegram.failed', 'max.failed', 'mail.failed'] as $type) {
            $this->notify($a, $type);
        }
        $other = $this->notify($b);
        $unrelated = $this->notify(null, 'mail.failed');
        $user = self::getContainer()->get(UserManager::class)->create('test-' . $this->form . '@example.com', 'Reader');
        $this->db->executeStatement('INSERT INTO itk_notification_read (notification_id, user_id, read_at) VALUES (?, ?, now())', [$notification, $user->id]);

        $this->retention->remove($a);

        self::assertSame([$b], $this->ids());
        self::assertNull($this->em->find(Request::class, $a));
        self::assertFalse($this->db->fetchOne('SELECT 1 FROM itk_request_queue WHERE request_id = ?', [$a]));
        self::assertFalse($this->db->fetchOne("SELECT 1 FROM itk_notification WHERE payload->>'requestId' = ?", [(string) $a]));
        self::assertFalse($this->db->fetchOne('SELECT 1 FROM itk_notification_read WHERE notification_id = ?', [$notification]));
        self::assertSame(2, (int) $this->db->fetchOne('SELECT COUNT(*) FROM itk_notification WHERE id IN (?, ?)', [$other, $unrelated]));
    }

    #[Test]
    public function removeOfAnUnknownRequestIsNotFound(): void
    {
        $orphan = $this->notify(2147483647);
        try {
            $this->retention->remove(2147483647);
            self::fail('Expected a 404');
        } catch (ContentException $e) {
            self::assertSame(404, $e->status());
            self::assertSame(I18n::t('http.request_not_found'), $e->getMessage());
        }
        self::assertTrue($this->em->isOpen());
        self::assertFalse($this->db->fetchOne('SELECT 1 FROM itk_notification WHERE id = ?', [$orphan]));
    }

    #[Test]
    public function removeTwiceIsNotFoundTheSecondTime(): void
    {
        $id = $this->request();
        $this->retention->remove($id);
        $this->expectException(ContentException::class);
        $this->expectExceptionCode(404);
        $this->retention->remove($id);
    }

    #[Test]
    public function pruneRemovesOnlyOldRequestsThatAreNotFailedQueuedOrUnfinished(): void
    {
        $saved = $this->request();
        $this->db->executeStatement("UPDATE itk_request SET channels = '{}' WHERE id = ?", [$saved]);
        $failed = $this->request(Request::DELIVERY_FAILED);
        $queued = $this->request();
        $this->queue($queued);
        $unfinished = $this->request();
        $this->db->executeStatement('UPDATE itk_request SET channels = ? WHERE id = ?', ['{"telegram":{"state":"pending","error":null,"job":"j1"}}', $unfinished]);
        $this->request(Request::DELIVERY_SENT);
        $fresh = $this->request(old: false);

        $result = $this->retention->prune(30);

        self::assertSame([$failed, $queued, $unfinished, $fresh], $this->ids());
        self::assertGreaterThanOrEqual(2, $result['removed']);
        self::assertGreaterThanOrEqual(3, $result['kept']);
    }

    #[Test]
    public function pruneTreatsEmptyArrayChannelsAsNoChannels(): void
    {
        $id = $this->request();
        self::assertSame('[]', $this->db->fetchOne('SELECT channels::text FROM itk_request WHERE id = ?', [$id]));

        $this->retention->prune(30);

        self::assertSame([], $this->ids());
    }

    #[Test]
    public function pruneDryRunChangesNothingAndReportsTheSameNumbers(): void
    {
        $before = $this->retention->prune(30, true);
        $old = $this->request();
        $failed = $this->request(Request::DELIVERY_FAILED);
        $fresh = $this->request(old: false);
        $note = $this->notify($old);

        $dry = $this->retention->prune(30, true);
        self::assertSame([$old, $failed, $fresh], $this->ids());
        self::assertSame($note, $this->db->fetchOne('SELECT id FROM itk_notification WHERE id = ?', [$note]));
        self::assertSame($before['removed'] + 1, $dry['removed']);
        self::assertSame($before['kept'] + 1, $dry['kept']);
        self::assertSame($dry, $this->retention->prune(30));
        self::assertSame([$failed, $fresh], $this->ids());
    }

    #[Test]
    public function pruneErasesTheBellNotificationsOfThePrunedRequestsOnly(): void
    {
        $deleted = $this->notify($this->request());
        $kept = $this->notify($this->request(Request::DELIVERY_FAILED));

        $this->retention->prune(30);

        self::assertSame([$kept], $this->db->fetchFirstColumn('SELECT id FROM itk_notification WHERE id IN (?, ?)', [$deleted, $kept]));
    }

    #[Test]
    public function pruneWorksInBatches(): void
    {
        $this->db->executeStatement("INSERT INTO itk_request (form_key, data, work, delivery, locale, created_at) SELECT ?, '{}', 'new', 'pending', 'en', now() - interval '100 days' FROM generate_series(1, 205)", [$this->form]);

        self::assertGreaterThanOrEqual(205, $this->retention->prune(30)['removed']);
        self::assertSame([], $this->ids());
    }

    private function request(string $delivery = Request::DELIVERY_PENDING, bool $old = true): int
    {
        $request = new Request($this->form);
        if ($old) {
            $request->createdAt = new \DateTimeImmutable('-100 days');
        }
        if (Request::DELIVERY_PENDING !== $delivery) {
            $request->markChannel(Request::CHANNEL_TELEGRAM, $delivery);
        }
        $this->em->persist($request);
        $this->em->flush();

        return (int) $request->id;
    }

    /** @return list<int> */
    private function ids(): array
    {
        return $this->db->fetchFirstColumn('SELECT id FROM itk_request WHERE form_key = ? ORDER BY id', [$this->form]);
    }

    private function queue(int $id): void
    {
        $this->db->executeStatement("INSERT INTO itk_request_queue (id, request_id, kind, payload, available_at) VALUES (?, ?, 'messenger', '{}', 0)", [\bin2hex(\random_bytes(16)), $id]);
    }

    private function notify(?int $id, string $type = 'request.new'): int
    {
        $payload = null === $id ? '{}' : \json_encode(['requestId' => $id], \JSON_THROW_ON_ERROR);

        return (int) $this->db->fetchOne("INSERT INTO itk_notification (type, title, body, level, payload, created_at) VALUES (?, 't', 'b', 'info', ?, now()) RETURNING id", [$type, $payload]);
    }
}
