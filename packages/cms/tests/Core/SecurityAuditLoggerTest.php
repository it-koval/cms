<?php

declare(strict_types=1);

namespace Itk\Cms\Tests\Core;

use Itk\Cms\Entity\Role;
use Itk\Cms\Entity\User;
use Itk\Cms\Security\Access;
use Itk\Cms\Security\SecurityAuditLogger;
use Itk\Cms\Tests\App\RecordingLogger;
use PHPUnit\Framework\Attributes\Test;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\RequestStack;
use Symfony\Component\Security\Core\Authentication\Token\UsernamePasswordToken;

/** @internal */
final class SecurityAuditLoggerTest extends KernelTestCase
{
    private RecordingLogger $logger;

    protected function setUp(): void
    {
        self::bootKernel();
        $this->logger = self::getContainer()->get('logger');
        $this->logger->records = [];
    }

    #[Test]
    public function aRecordCarriesEventActorTargetSourceAndNoRawAddress(): void
    {
        $c = self::getContainer();
        $admin = new User('admin@example.test', 'Admin', Role::ADMIN);
        $target = new User('target@example.test', 'Target');
        $storage = $c->get('security.token_storage');
        $storage->setToken(new UsernamePasswordToken($admin, 'itk_admin', []));
        $stack = $c->get('request_stack');
        $stack->push(Request::create('/', server: ['REMOTE_ADDR' => '203.0.113.7']));
        try {
            $c->get(SecurityAuditLogger::class)->record(SecurityAuditLogger::PASSWORD_SET, $target);
        } finally {
            $stack->pop();
            $storage->setToken(null);
        }

        self::assertCount(1, $this->logger->records);
        $record = $this->logger->records[0];
        self::assertSame('info', $record['level']);
        self::assertSame('Security event: {event}', $record['message']);
        self::assertSame([
            'event' => 'password_set',
            'actor' => $admin->id,
            'target' => $target->id,
            'ip' => \hash_hmac('sha256', '203.0.113.7', $c->getParameter('kernel.secret')),
            'source' => 'http',
        ], $record['context']);
        self::assertStringNotContainsString('203.0.113.7', \json_encode($this->logger->records, \JSON_THROW_ON_ERROR));
    }

    #[Test]
    public function withoutARequestTheSourceIsCliAndTheAddressIsNull(): void
    {
        self::getContainer()->get(SecurityAuditLogger::class)->record(SecurityAuditLogger::PASSWORD_SET);

        $context = $this->logger->records[0]['context'];
        self::assertSame('cli', $context['source']);
        self::assertNull($context['ip']);
    }

    #[Test]
    public function anEmptySecretGivesNoAddress(): void
    {
        $logger = new RecordingLogger();
        $stack = new RequestStack();
        $stack->push(Request::create('/', server: ['REMOTE_ADDR' => '203.0.113.7']));
        $audit = new SecurityAuditLogger($logger, self::getContainer()->get(Access::class), $stack, '');
        $audit->record(SecurityAuditLogger::SIGN_IN);

        self::assertSame('http', $logger->records[0]['context']['source']);
        self::assertNull($logger->records[0]['context']['ip']);
    }

    #[Test]
    public function contextCannotOverrideTheReservedKeys(): void
    {
        self::getContainer()->get(SecurityAuditLogger::class)->record('x', null, [
            'actor' => 'evil', 'target' => 'evil', 'event' => 'evil', 'source' => 'evil', 'ip' => 'evil', 'role' => 'r',
        ]);

        self::assertSame([
            'event' => 'x', 'actor' => null, 'target' => null, 'ip' => null, 'source' => 'cli', 'role' => 'r',
        ], $this->logger->records[0]['context']);
    }

    #[Test]
    public function failuresAreWarnings(): void
    {
        $audit = self::getContainer()->get(SecurityAuditLogger::class);
        $audit->record(SecurityAuditLogger::SIGN_IN_FAILED);
        $audit->record(SecurityAuditLogger::TWO_FACTOR_FAILED);
        $audit->record(SecurityAuditLogger::TWO_FACTOR_LOCKED);
        $audit->record(SecurityAuditLogger::SIGN_IN);

        self::assertSame(['warning', 'warning', 'warning', 'info'], \array_column($this->logger->records, 'level'));
    }
}
