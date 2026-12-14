<?php

declare(strict_types=1);

namespace Itk\Cms\Security;

use Itk\Cms\Entity\User;
use Itk\Cms\Mcp\ApiTokenAuthenticator;
use Symfony\Component\EventDispatcher\Attribute\AsEventListener;
use Symfony\Component\Security\Http\Event\LoginFailureEvent;
use Symfony\Component\Security\Http\Event\LoginSuccessEvent;

/** @internal */
#[AsEventListener(event: LoginSuccessEvent::class, method: 'onSuccess')]
#[AsEventListener(event: LoginFailureEvent::class, method: 'onFailure')]
final class SecurityAuditListener
{
    public function __construct(private readonly SecurityAuditLogger $audit)
    {
    }

    public function onSuccess(LoginSuccessEvent $e): void
    {
        if ($e->getAuthenticator() instanceof ApiTokenAuthenticator) {
            return;
        }
        $user = $e->getUser();
        if ($user instanceof User) {
            $this->audit->record(SecurityAuditLogger::SIGN_IN, $user, ['firewall' => $e->getFirewallName()], $user);
        }
    }

    public function onFailure(LoginFailureEvent $e): void
    {
        if ($e->getAuthenticator() instanceof ApiTokenAuthenticator) {
            return;
        }
        try {
            $user = $e->getPassport()?->getUser();
        } catch (\Throwable) {
            $user = null;
        }
        $this->audit->record(SecurityAuditLogger::SIGN_IN_FAILED, $user instanceof User ? $user : null, [
            'reason' => (new \ReflectionClass($e->getException()))->getShortName(),
            'firewall' => $e->getFirewallName(),
        ]);
    }
}
