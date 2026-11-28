<?php

declare(strict_types=1);

namespace Itk\Cms\Tests\Core;

use Itk\Cms\Content\RedirectService;
use Itk\Cms\Event\RecordPublished;
use Itk\Cms\Event\RecordPublishing;
use Itk\Cms\Tests\Core\Fixture\ResourceKernelTestCase;
use PHPUnit\Framework\Attributes\Test;
use Symfony\Component\EventDispatcher\EventDispatcherInterface;

/** previousUrl in the publish events of a page: the address of the last saved publication before this one. */
final class PreviousUrlEventTest extends ResourceKernelTestCase
{
    /** @var list<array{string, array<string, mixed>}> */
    private array $seen = [];

    protected function prepare(): void
    {
        parent::prepare();
        $this->seen = [];
        $events = self::getContainer()->get(EventDispatcherInterface::class);
        $listener = function (object $event): void {
            $this->seen[] = [$event::class, $event->data];
        };
        $events->addListener(RecordPublishing::class, $listener);
        $events->addListener(RecordPublished::class, $listener);
    }

    protected function clean(): void
    {
        $redirects = self::getContainer()->get(RedirectService::class);
        foreach ($redirects->all() as $row) {
            if (\str_starts_with($row->fromPath, '/test-')) {
                $redirects->remove($row->id);
            }
        }
        parent::clean();
    }

    /** @return list<mixed> previousUrl of the events of this class, in order */
    private function previous(string $class): array
    {
        $out = [];
        foreach ($this->seen as [$event, $data]) {
            if ($event === $class) {
                self::assertArrayHasKey('previousUrl', $data);
                $out[] = $data['previousUrl'];
            }
        }

        return $out;
    }

    #[Test]
    public function theFirstPublicationHasNoPreviousUrl(): void
    {
        $p = $this->page('default', 'Цены', '/test-prices');
        $this->pages->publish($p['id']);

        self::assertSame([null], $this->previous(RecordPublishing::class));
        self::assertSame([null], $this->previous(RecordPublished::class));
    }

    #[Test]
    public function aNewAddressShowsTheOldOneInBothEvents(): void
    {
        $p = $this->page('default', 'Цены', '/test-prices');
        $this->pages->publish($p['id']);
        $this->pages->update($p['id'], 'ru', ['url' => '/test-Plans']);
        $this->pages->publish($p['id']);

        self::assertSame([null, '/test-prices'], $this->previous(RecordPublishing::class));
        self::assertSame([null, '/test-prices'], $this->previous(RecordPublished::class));
    }

    #[Test]
    public function anUnpublishedVersionStillGivesItsAddress(): void
    {
        $p = $this->page('default', 'Цены', '/test-prices');
        $this->pages->publish($p['id']);
        $this->pages->unpublish($p['id']);
        $this->pages->update($p['id'], 'ru', ['url' => '/test-plans']);
        $this->pages->publish($p['id']);

        self::assertSame([null, '/test-prices'], $this->previous(RecordPublishing::class));
        self::assertSame([null, '/test-prices'], $this->previous(RecordPublished::class));
    }

    #[Test]
    public function republishGivesTheCurrentAddress(): void
    {
        $p = $this->page('default', 'Цены', '/test-prices');
        $this->pages->publish($p['id']);
        $this->pages->unpublish($p['id']);
        $this->seen = [];
        $this->pages->republish($p['id']);

        self::assertSame(['/test-prices'], $this->previous(RecordPublishing::class));
        self::assertSame(['/test-prices'], $this->previous(RecordPublished::class));
    }

    #[Test]
    public function aCollectionRecordHasNoPreviousUrlKey(): void
    {
        $trip = $this->trip('Тур');
        $this->collections->publish('test_trips', $trip['id']);

        self::assertNotSame([], $this->seen);
        foreach ($this->seen as [, $data]) {
            self::assertArrayNotHasKey('previousUrl', $data);
        }
    }
}
