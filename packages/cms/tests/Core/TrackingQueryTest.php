<?php

declare(strict_types=1);

namespace Itk\Cms\Tests\Core;

use Itk\Cms\Support\TrackingQuery;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\TestCase;

/** Из строки запроса убираются только рекламные метки, остальные параметры сохраняют порядок и написание. */
final class TrackingQueryTest extends TestCase
{
    /** @return iterable<array{?string, string}> */
    public static function queries(): iterable
    {
        foreach ([null, '', '&', '&&', 'utm_source=a', 'UTM_Source=a', 'utm_source=a&utm_medium=b', 'yclid=1', 'ysclid=1', '_openstat=x', 'gclid=1', 'gbraid=1', 'wbraid=1', 'dclid=1', 'fbclid=1', 'msclkid=1', 'YCLID=1', 'gclid', 'gclid=', '%75tm_source=a'] as $query) {
            yield [$query, ''];
        }
        foreach (['foo=1', 'utm_source[]=a', 'utm_source%5B0%5D=a', 'utm_source[x]=a', 'utm=a', 'utmsource=a', 'xutm_source=a', 'yclid2=1'] as $query) {
            yield [$query, $query];
        }
        yield ['page=2&utm_source=a', 'page=2'];
        yield ['a=1&gclid=2&b=3', 'a=1&b=3'];
        yield ['B=2&gclid=&utm_source%5B0%5D=a&yclid=3', 'B=2&utm_source%5B0%5D=a'];
        yield ['&z=%2b&gclid=2&&a=1=2&z=+&', 'z=%2b&a=1=2&z=+'];
    }

    #[Test]
    #[DataProvider('queries')]
    public function restDropsOnlyTheAdvertisingTags(?string $query, string $expected): void
    {
        self::assertSame($expected, TrackingQuery::rest($query));
    }
}
