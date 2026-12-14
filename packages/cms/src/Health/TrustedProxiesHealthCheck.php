<?php

declare(strict_types=1);

namespace Itk\Cms\Health;

use Itk\Cms\I18n\I18n;
use Symfony\Component\HttpFoundation\IpUtils;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\RequestStack;

/** @internal */
final class TrustedProxiesHealthCheck implements HealthCheckInterface
{
    public function __construct(private readonly RequestStack $requests)
    {
    }

    public function name(): string
    {
        return I18n::t('ops.health_proxies_name');
    }

    public function check(): HealthResult
    {
        $proxies = Request::getTrustedProxies();
        $request = $this->requests->getMainRequest();
        $remote = $request?->server->get('REMOTE_ADDR');
        if (null === $request || !\filter_var($remote, \FILTER_VALIDATE_IP)) {
            return [] !== $proxies
                ? HealthResult::ok(I18n::t('ops.health_proxies_ok_configured', ['list' => \implode(', ', \array_slice($proxies, 0, 5)) . (\count($proxies) > 5 ? ', …' : '')]))
                : HealthResult::off(I18n::t('ops.health_proxies_cli'));
        }

        $trusted = [] !== $proxies && IpUtils::checkIp($remote, $proxies);
        $forwarded = $request->headers->has('X-Forwarded-For') || $request->headers->has('Forwarded') || $request->headers->has('X-Forwarded-Proto');
        if ($trusted) {
            return HealthResult::ok(I18n::t('ops.health_proxies_ok_trusted', ['proxy' => $remote]));
        }
        if ($forwarded) {
            return HealthResult::warn(I18n::t('ops.health_proxies_untrusted', ['address' => $remote]));
        }
        if ([] === $proxies && IpUtils::isPrivateIp($remote) && !IpUtils::checkIp($remote, ['127.0.0.0/8', '::1'])) {
            return HealthResult::warn(I18n::t('ops.health_proxies_none', ['address' => $remote]));
        }

        return HealthResult::ok(I18n::t('ops.health_proxies_ok_direct'));
    }
}
