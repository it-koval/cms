<?php

declare(strict_types=1);

namespace Itk\Cms\Tests\Core;

use Itk\Cms\Health\HealthResult;
use Itk\Cms\Health\TrustedProxiesHealthCheck;
use Itk\Cms\I18n\I18n;
use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\TestCase;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\RequestStack;

final class TrustedProxiesHealthCheckTest extends TestCase
{
    /** @var string[] */
    private array $proxies;
    private int $headers;

    protected function setUp(): void
    {
        $this->proxies = Request::getTrustedProxies();
        $this->headers = Request::getTrustedHeaderSet();
        Request::setTrustedProxies([], Request::HEADER_X_FORWARDED_FOR);
    }

    protected function tearDown(): void
    {
        Request::setTrustedProxies($this->proxies, $this->headers);
    }

    private function check(?Request $request): HealthResult
    {
        $stack = new RequestStack();
        if (null !== $request) {
            $stack->push($request);
        }

        return (new TrustedProxiesHealthCheck($stack))->check();
    }

    #[Test]
    public function noRequestAndNoProxiesIsOffNotAWarning(): void
    {
        $result = $this->check(null);
        self::assertSame(HealthResult::OFF, $result->status);
        self::assertSame(I18n::t('ops.health_proxies_cli'), $result->message);
    }

    #[Test]
    public function noRequestWithProxiesSetIsOkAndNamesThem(): void
    {
        Request::setTrustedProxies(['10.0.0.0/8'], Request::HEADER_X_FORWARDED_FOR);
        $result = $this->check(null);
        self::assertSame(HealthResult::OK, $result->status);
        self::assertStringContainsString('10.0.0.0/8', $result->message);
    }

    #[Test]
    public function aPrivateNonLoopbackAddressWithoutTrustedProxiesWarns(): void
    {
        $result = $this->check(new Request(server: ['REMOTE_ADDR' => '172.18.0.5']));
        self::assertSame(HealthResult::WARN, $result->status);
        self::assertStringContainsString('172.18.0.5', $result->message);
    }

    #[Test]
    public function loopbackWithoutProxiesIsFine(): void
    {
        foreach (['127.0.0.1', '::1'] as $address) {
            self::assertSame(HealthResult::OK, $this->check(new Request(server: ['REMOTE_ADDR' => $address]))->status);
        }
    }

    #[Test]
    public function aPublicAddressWithoutProxyHeadersIsFine(): void
    {
        self::assertSame(HealthResult::OK, $this->check(new Request(server: ['REMOTE_ADDR' => '8.8.8.8']))->status);
    }

    #[Test]
    public function proxyHeadersFromAnUntrustedAddressWarn(): void
    {
        foreach ([[], ['10.0.0.0/8']] as $proxies) {
            Request::setTrustedProxies($proxies, Request::HEADER_X_FORWARDED_FOR);
            foreach (['X-Forwarded-For' => '1.2.3.4', 'Forwarded' => 'for=1.2.3.4', 'X-Forwarded-Proto' => 'https'] as $header => $value) {
                $request = new Request(server: ['REMOTE_ADDR' => '8.8.8.8']);
                $request->headers->set($header, $value);
                $result = $this->check($request);
                self::assertSame(HealthResult::WARN, $result->status);
                self::assertStringContainsString('8.8.8.8', $result->message);
                self::assertStringNotContainsString('1.2.3.4', $result->message);
            }
        }
    }

    #[Test]
    public function aTrustedProxyIsOk(): void
    {
        Request::setTrustedProxies(['private_ranges'], Request::HEADER_X_FORWARDED_FOR);
        $request = new Request(server: ['REMOTE_ADDR' => '172.18.0.5', 'HTTP_X_FORWARDED_FOR' => '1.2.3.4']);
        $result = $this->check($request);
        self::assertSame(HealthResult::OK, $result->status);
        self::assertStringContainsString('172.18.0.5', $result->message);
    }

    #[Test]
    public function anInvalidAddressDoesNotThrow(): void
    {
        self::assertSame(HealthResult::OFF, $this->check(new Request(server: ['REMOTE_ADDR' => 'garbage']))->status);
        self::assertSame(HealthResult::OFF, $this->check(new Request())->status);
    }
}
