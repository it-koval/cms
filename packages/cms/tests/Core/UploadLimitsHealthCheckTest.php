<?php

declare(strict_types=1);

namespace Itk\Cms\Tests\Core;

use Itk\Cms\Health\HealthResult;
use Itk\Cms\Health\UploadLimitsHealthCheck;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\TestCase;

final class UploadLimitsHealthCheckTest extends TestCase
{
    /** @return iterable<string, array{string, string, bool, string, list<string>}> */
    public static function limits(): iterable
    {
        yield 'kit' => ['256M', '256M', false, HealthResult::OK, ['20', '256']];
        yield 'file limit' => ['2M', '8M', false, HealthResult::WARN, ['2', '2M', '8M', '20']];
        yield 'post limit' => ['64M', '8M', false, HealthResult::WARN, ['8', '64M', '8M']];
        yield 'zero post limit' => ['64M', '0', false, HealthResult::OK, ['64']];
        yield 'negative post limit' => ['64M', '-1', false, HealthResult::OK, ['64']];
        yield 'equal to site limit' => ['20M', '20M', false, HealthResult::OK, ['20']];
        yield 'gigabytes' => ['1G', '1G', true, HealthResult::OK, ['1024']];
        yield 'zero file limit' => ['0', '8M', false, HealthResult::WARN, ['0']];
        yield 'empty settings' => ['', '', false, HealthResult::WARN, ['0']];
    }

    /** @param list<string> $parts */
    #[Test]
    #[DataProvider('limits')]
    public function comparesTheEffectivePhpLimitWithTheSiteLimit(string $file, string $post, bool $console, string $status, array $parts): void
    {
        $result = UploadLimitsHealthCheck::evaluate(20, $file, $post, $console);
        self::assertSame($status, $result->status);
        foreach ($parts as $part) {
            self::assertStringContainsString($part, $result->message);
        }
    }

    #[Test]
    public function theConsoleWarnsThatTheWebServerMayReadAnotherIniFile(): void
    {
        $result = UploadLimitsHealthCheck::evaluate(20, '2M', '8M', true);
        self::assertSame(HealthResult::WARN, $result->status);
        self::assertStringContainsString('php.ini', $result->message);
        self::assertNotSame(UploadLimitsHealthCheck::evaluate(20, '2M', '8M', false)->message, $result->message);
    }

    #[Test]
    public function checksTheCurrentPhpSettings(): void
    {
        $check = new UploadLimitsHealthCheck(20);
        self::assertNotSame('', $check->name());
        $result = $check->check();
        self::assertInstanceOf(HealthResult::class, $result);
        self::assertContains($result->status, [HealthResult::OK, HealthResult::WARN]);
    }
}
