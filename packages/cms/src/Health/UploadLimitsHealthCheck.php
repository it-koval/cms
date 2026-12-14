<?php

declare(strict_types=1);

namespace Itk\Cms\Health;

use Itk\Cms\I18n\I18n;
use Symfony\Component\DependencyInjection\Attribute\Autowire;

/** @internal */
final class UploadLimitsHealthCheck implements HealthCheckInterface
{
    public function __construct(#[Autowire(param: 'itk_cms.max_upload_mb')] private readonly int $maxMb)
    {
    }

    public function name(): string
    {
        return I18n::t('ops.health_upload_limits_name');
    }

    public function check(): HealthResult
    {
        return self::evaluate($this->maxMb, (string) \ini_get('upload_max_filesize'), (string) \ini_get('post_max_size'), \in_array(\PHP_SAPI, ['cli', 'phpdbg'], true));
    }

    public static function evaluate(int $siteMb, string $uploadMax, string $postMax, bool $console): HealthResult
    {
        $file = \ini_parse_quantity($uploadMax);
        $post = \ini_parse_quantity($postMax);
        $limit = $post > 0 ? \min($file, $post) : $file;
        $php = \intdiv(\max($limit, 0), 1048576);
        if ($limit < $siteMb * 1048576) {
            $params = ['php' => $php, 'file' => $uploadMax, 'post' => $postMax, 'mb' => $siteMb];

            return HealthResult::warn($console ? I18n::t('ops.health_upload_limits_low_cli', $params) : I18n::t('ops.health_upload_limits_low', $params));
        }

        return HealthResult::ok(I18n::t('ops.health_upload_limits_ok', ['mb' => $siteMb, 'php' => $php]));
    }
}
