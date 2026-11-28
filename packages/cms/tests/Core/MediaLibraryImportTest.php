<?php

declare(strict_types=1);

namespace Itk\Cms\Tests\Core;

use Doctrine\ORM\EntityManagerInterface;
use Itk\Cms\Content\ContentException;
use Itk\Cms\Entity\MediaFolder;
use Itk\Cms\I18n\I18n;
use Itk\Cms\Media\GenerateImageVariants;
use Itk\Cms\Media\MediaLibrary;
use Itk\Cms\Media\MediaService;
use PHPUnit\Framework\Attributes\Test;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;

/** MediaLibrary::import() and list(): a file of the site's own code goes into the library. */
final class MediaLibraryImportTest extends KernelTestCase
{
    private MediaLibrary $library;
    private string $dir;
    /** @var list<string> */
    private array $ids = [];

    protected function setUp(): void
    {
        self::bootKernel();
        $this->library = self::getContainer()->get(MediaLibrary::class);
        $this->dir = \sys_get_temp_dir() . '/test-import-' . \bin2hex(\random_bytes(4));
        \mkdir($this->dir);
    }

    protected function tearDown(): void
    {
        $media = self::getContainer()->get(MediaService::class);
        foreach ($this->ids as $id) {
            try {
                $media->remove($id);
            } catch (\Throwable) {
            }
        }
        $em = self::getContainer()->get(EntityManagerInterface::class);
        $em->clear();
        $em->getConnection()->executeStatement('DELETE FROM itk_media_folder WHERE name LIKE \'Test%\'');
        foreach (\glob($this->dir . '/{,.}*', \GLOB_BRACE) ?: [] as $f) {
            \is_file($f) && \unlink($f);
        }
        @\rmdir($this->dir);
        parent::tearDown();
    }

    private function png(string $name = 'photo.png'): string
    {
        $img = \imagecreatetruecolor(300, 200);
        $path = $this->dir . '/' . $name;
        \imagepng($img, $path);

        return $path;
    }

    /** @return array<string, mixed> */
    private function import(string $path, ?string $name = null, ?string $folderId = null): array
    {
        $row = $this->library->import($path, $name, $folderId);
        $this->ids[] = $row['id'];

        return $row;
    }

    /** @return list<string> */
    private function sources(): array
    {
        $files = \array_map('basename', \glob($this->dir . '/*') ?: []);
        \sort($files);

        return $files;
    }

    private function expectFailure(int $status, ?string $text, callable $call): void
    {
        try {
            $call();
        } catch (ContentException $e) {
            self::assertSame($status, $e->getCode());
            if (null !== $text) {
                self::assertSame($text, $e->getMessage());
            }

            return;
        }
        self::fail('ContentException expected');
    }

    #[Test]
    public function anImageIsImportedAndTheSourceStaysUntouched(): void
    {
        $path = $this->png();
        $hash = \md5_file($path);
        $before = \count(self::getContainer()->get('messenger.transport.async')->getSent());

        $row = $this->import($path);

        self::assertFileExists($path);
        self::assertSame($hash, \md5_file($path));
        self::assertSame(['photo.png'], $this->sources());
        self::assertMatchesRegularExpression('#^/uploads/media/\d{4}/\d{2}/photo-[0-9a-f]{6}\.png$#', $row['src']);
        self::assertFileExists(self::getContainer()->getParameter('kernel.project_dir') . '/public' . $row['src']);
        self::assertSame('image/png', $row['mime']);
        self::assertSame(\filesize($path), $row['size']);
        self::assertSame(300, $row['width']);
        self::assertSame(200, $row['height']);
        self::assertSame('photo.png', $row['name']);
        self::assertSame('photo.png', $row['originalName']);
        self::assertSame(['id', 'src', 'name', 'originalName', 'mime', 'size', 'width', 'height'], \array_keys($row));

        $sent = self::getContainer()->get('messenger.transport.async')->getSent();
        self::assertCount($before + 1, $sent);
        $message = $sent[$before]->getMessage();
        self::assertInstanceOf(GenerateImageVariants::class, $message);
        self::assertSame($row['id'], $message->mediaId);
    }

    #[Test]
    public function aPdfIsNotQueued(): void
    {
        $path = $this->dir . '/doc.pdf';
        \file_put_contents($path, "%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n");
        $before = \count(self::getContainer()->get('messenger.transport.async')->getSent());

        $row = $this->import($path);

        self::assertSame('application/pdf', $row['mime']);
        self::assertSame(0, $row['width']);
        self::assertSame(0, $row['height']);
        self::assertCount($before, self::getContainer()->get('messenger.transport.async')->getSent());
    }

    #[Test]
    public function theNameIsTheFileNameUnlessGiven(): void
    {
        $path = $this->png();

        $given = $this->import($path, 'Обложка');
        self::assertSame('Обложка', $given['name']);
        self::assertSame('Обложка', $given['originalName']);

        foreach ([null, '', '   '] as $empty) {
            $row = $this->import($path, $empty);
            self::assertSame('photo.png', $row['name']);
            self::assertSame('photo.png', $row['originalName']);
        }
    }

    #[Test]
    public function aLongNameIsCutTo255Characters(): void
    {
        $row = $this->import($this->png(), \str_repeat('я', 300) . '.png');

        self::assertSame(255, \mb_strlen($row['name']));
        self::assertSame(255, \mb_strlen($row['originalName']));
    }

    #[Test]
    public function aFileGoesIntoTheGivenFolderAndAnUnknownFolderIs404(): void
    {
        $em = self::getContainer()->get(EntityManagerInterface::class);
        $folder = new MediaFolder('Test import');
        $em->persist($folder);
        $em->flush();
        $path = $this->png();

        $row = $this->import($path, null, $folder->id);
        $media = self::getContainer()->get(MediaService::class);
        self::assertSame($folder->id, $media->find($row['id'])->folderId());

        $this->expectFailure(404, I18n::t('http.folder_not_found'), fn () => $this->library->import($path, null, 'no-such-folder'));
        self::assertSame(['photo.png'], $this->sources());
    }

    #[Test]
    public function aMissingOrUnreadableFileIs422(): void
    {
        $text = I18n::t('http.media_unreadable');
        $this->expectFailure(422, $text, fn () => $this->library->import($this->dir . '/nothing.png'));
        $this->expectFailure(422, $text, fn () => $this->library->import($this->dir));

        $path = $this->png('locked.png');
        \chmod($path, 0000);
        if (!\is_readable($path)) { // root reads everything
            $this->expectFailure(422, $text, fn () => $this->library->import($path));
        }
        \chmod($path, 0644);
        self::assertSame(['locked.png'], $this->sources());
    }

    #[Test]
    public function aTypeThatIsNotAllowedIs415(): void
    {
        $path = $this->dir . '/note.txt';
        \file_put_contents($path, 'plain text');

        $this->expectFailure(415, null, fn () => $this->library->import($path));
        self::assertSame(['note.txt'], $this->sources());
    }

    #[Test]
    public function aFileAboveTheLimitIs413(): void
    {
        $limit = (int) self::getContainer()->getParameter('itk_cms.max_upload_mb') * 1024 * 1024;
        $path = $this->png('big.png');
        $h = \fopen($path, 'c');
        \ftruncate($h, $limit + 1); // a sparse file: nothing is written
        \fclose($h);

        $this->expectFailure(413, null, fn () => $this->library->import($path));
        self::assertSame(['big.png'], $this->sources());
    }

    #[Test]
    public function listShowsTheImportedFilesNewestFirst(): void
    {
        $first = $this->import($this->png('one.png'));
        $second = $this->import($this->png('two.png'));

        $ids = \array_column($this->library->list(), 'id');
        $a = \array_search($first['id'], $ids, true);
        $b = \array_search($second['id'], $ids, true);
        self::assertIsInt($a);
        self::assertIsInt($b);
        self::assertLessThan($a, $b);
        self::assertSame($second, $this->library->list()[$b]);
    }

    #[Test]
    public function theLibraryIsPublicAndItsMethodsAreTheContract(): void
    {
        $class = new \ReflectionClass(MediaLibrary::class);
        self::assertStringNotContainsString('@internal', (string) $class->getDocComment());
        self::assertSame('array', (string) $class->getMethod('import')->getReturnType());
        self::assertSame('array', (string) $class->getMethod('list')->getReturnType());
        $redirect = (new \ReflectionClass(\Itk\Cms\Content\ContentReader::class))->getMethod('redirect');
        self::assertTrue($redirect->isPublic());
        self::assertFalse($redirect->isStatic());
        self::assertSame('?array', (string) $redirect->getReturnType());
        self::assertTrue(self::getContainer()->has(MediaLibrary::class));
    }
}
