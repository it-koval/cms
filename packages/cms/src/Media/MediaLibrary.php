<?php

declare(strict_types=1);

namespace Itk\Cms\Media;

use Itk\Cms\Entity\MediaFile;

/**
 * The media library for the code of a site: put a file of the server into it and read what it holds.
 * A row is { id, src (the path from the site root, /uploads/media/…), name (the title in the admin), originalName, mime, size (bytes), width, height (0 for a PDF) }.
 *
 *   import('/path/to/photo.jpg', 'Photo', $folderId) → the row of the new file; the source file stays where it is and is not changed
 *   list() → every file, the newest first
 *
 * Errors are Itk\Cms\Content\ContentException: 404 an unknown folder, 422 a file that is missing or unreadable, 415 a type that is not allowed, 413 above itk_cms.max_upload_mb.
 * Nothing is matched or deduplicated here: a site that imports twice gets two files.
 */
final class MediaLibrary
{
    public function __construct(private readonly MediaService $media)
    {
    }

    /**
     * @param string|null $name the name in the library (the file name when empty or null)
     * @param string|null $folderId a folder id (the top level when null)
     *
     * @return array{id: string, src: string, name: string, originalName: string, mime: string, size: int, width: int, height: int}
     */
    public function import(string $path, ?string $name = null, ?string $folderId = null): array
    {
        return $this->row($this->media->importFile($path, $name, $folderId));
    }

    /** @return list<array{id: string, src: string, name: string, originalName: string, mime: string, size: int, width: int, height: int}> */
    public function list(): array
    {
        return \array_map($this->row(...), $this->media->list());
    }

    /** @return array{id: string, src: string, name: string, originalName: string, mime: string, size: int, width: int, height: int} */
    private function row(MediaFile $m): array
    {
        $p = $this->media->present($m);

        return [
            'id' => $m->id,
            'src' => (string) $p['src'],
            'name' => (string) $p['name'],
            'originalName' => $m->originalName,
            'mime' => $m->mime,
            'size' => $m->size,
            'width' => (int) $p['w'],
            'height' => (int) $p['h'],
        ];
    }
}
