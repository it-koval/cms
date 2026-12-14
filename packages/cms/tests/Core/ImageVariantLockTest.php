<?php

declare(strict_types=1);

namespace Itk\Cms\Tests\Core;

use Itk\Cms\Media\ImageVariants;
use Itk\Cms\Media\VariantBusyException;
use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\TestCase;
use Symfony\Component\Lock\Exception\LockConflictedException;
use Symfony\Component\Lock\Exception\LockStorageException;
use Symfony\Component\Lock\Key;
use Symfony\Component\Lock\LockFactory;
use Symfony\Component\Lock\PersistingStoreInterface;
use Symfony\Component\Lock\Store\InMemoryStore;

final class ImageVariantLockTest extends TestCase
{
    private const REL = '2026/10/photo-ab12.webp';

    private string $dir;
    private string $original;
    private string $out;
    private string $key;
    private LockFactory $factory;
    private ImageVariants $variants;

    protected function setUp(): void
    {
        $this->dir = \sys_get_temp_dir() . '/itk-variant-lock-' . \bin2hex(\random_bytes(4));
        \mkdir($this->dir . '/2026/10', 0775, true);
        $this->original = $this->picture();
        $this->factory = new LockFactory(new InMemoryStore());
        $this->variants = $this->make($this->factory);
        $this->out = $this->variants->variantPath(640, self::REL);
        $this->key = 'itk-variant:' . \sha1($this->out);
    }

    protected function tearDown(): void
    {
        $it = new \RecursiveIteratorIterator(new \RecursiveDirectoryIterator($this->dir, \FilesystemIterator::SKIP_DOTS), \RecursiveIteratorIterator::CHILD_FIRST);
        foreach ($it as $f) {
            $f->isDir() ? \rmdir($f->getPathname()) : \unlink($f->getPathname());
        }
        \rmdir($this->dir);
    }

    private function picture(): string
    {
        $path = $this->dir . '/2026/10/photo-ab12.jpg';
        $img = \imagecreatetruecolor(1200, 800);
        \imagejpeg($img, $path, 95);

        return $path;
    }

    private function make(?LockFactory $factory, ?bool $gdWebp = null): ImageVariants
    {
        return new ImageVariants($this->dir, '/uploads/media', [320, 640, 960, 1280, 1920, 2560], 82, 50_000_000, gdWebp: $gdWebp, locks: $factory);
    }

    #[Test]
    public function aBusyLockGivesVariantBusyExceptionAfterTheWait(): void
    {
        $lock = $this->factory->createLock($this->key, 60.0);
        self::assertTrue($lock->acquire());
        $start = \microtime(true);
        try {
            $this->variants->ensure($this->original, 640, self::REL, maxWait: 0.2);
            self::fail('A busy lock must stop generation.');
        } catch (VariantBusyException) {
            self::assertGreaterThanOrEqual(0.2, \microtime(true) - $start);
        }
        self::assertFileDoesNotExist($this->out);
        self::assertSame([], \glob(\dirname($this->out) . '/.tmp-*'));
    }

    #[Test]
    public function aFreeLockMakesTheVariantAndReleasesTheLock(): void
    {
        self::assertSame($this->out, $this->variants->ensure($this->original, 640, self::REL));
        self::assertFileExists($this->out);
        self::assertTrue($this->factory->createLock($this->key)->acquire());
    }

    #[Test]
    public function theFileMadeByANeighbourIsReturnedWithoutMakingItAgain(): void
    {
        $store = new FlakyStore(2, function (): void {
            \mkdir(\dirname($this->out), 0775, true);
            \file_put_contents($this->out, 'MARKER');
        });
        $variants = $this->make(new LockFactory($store));
        self::assertSame($this->out, $variants->ensure($this->original, 640, self::REL, maxWait: 5.0));
        self::assertSame('MARKER', \file_get_contents($this->out));
        self::assertSame([], \glob(\dirname($this->out) . '/.tmp-*'));
    }

    #[Test]
    public function withoutAMaxWaitTheWorkerWaitsForTheLock(): void
    {
        $store = new FlakyStore(3);
        $variants = $this->make(new LockFactory($store));
        self::assertSame($this->out, $variants->ensure($this->original, 640, self::REL));
        self::assertSame(4, $store->attempts);
        $info = \getimagesize($this->out);
        self::assertSame(640, $info[0]);
        self::assertSame(\IMAGETYPE_WEBP, $info[2]);
    }

    #[Test]
    public function withoutALockFactoryTheVariantIsMadeAsBefore(): void
    {
        self::assertSame($this->out, $this->make(null)->ensure($this->original, 640, self::REL));
        self::assertFileExists($this->out);
    }

    #[Test]
    public function aBrokenLockStoreIsSkipped(): void
    {
        $store = new FlakyStore(0, static function (): void {
            throw new LockStorageException();
        });
        $variants = $this->make(new LockFactory($store));
        self::assertSame($this->out, $variants->ensure($this->original, 640, self::REL));
        self::assertSame(1, $store->attempts);
        self::assertFileExists($this->out);
    }

    #[Test]
    public function nullStillMeansTheOriginalIsServed(): void
    {
        $variants = $this->make($this->factory, gdWebp: false);
        self::assertNull($variants->ensure($this->original, 640, self::REL));
        self::assertTrue($this->factory->createLock($this->key)->acquire());
    }
}

final class FlakyStore implements PersistingStoreInterface
{
    public int $attempts = 0;

    public function __construct(private readonly int $conflicts, private readonly ?\Closure $onSave = null)
    {
    }

    public function save(Key $key): void
    {
        if (++$this->attempts <= $this->conflicts) {
            throw new LockConflictedException();
        }
        if (null !== $this->onSave) {
            ($this->onSave)();
        }
    }

    public function delete(Key $key): void
    {
    }

    public function exists(Key $key): bool
    {
        return false;
    }

    public function putOffExpiration(Key $key, float $ttl): void
    {
    }
}
