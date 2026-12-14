<?php

declare(strict_types=1);

namespace Itk\Cms\Security;

use Itk\Cms\Entity\User;
use Monolog\Attribute\WithMonologChannel;
use Psr\Log\LoggerInterface;
use Psr\Log\LogLevel;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\HttpFoundation\RequestStack;

/** @internal */
#[WithMonologChannel('itk_security')]
final class SecurityAuditLogger
{
    public const SIGN_IN = 'sign_in'; // Password accepted, before any second step.
    public const SIGN_IN_FAILED = 'sign_in_failed';
    public const PASSWORD_SET = 'password_set';
    public const PASSWORD_RESET_SENT = 'password_reset_sent';
    public const TWO_FACTOR_ENABLED = 'two_factor_enabled';
    public const TWO_FACTOR_DISABLED = 'two_factor_disabled';
    public const TWO_FACTOR_RESET = 'two_factor_reset';
    public const RECOVERY_CODES_REGENERATED = 'recovery_codes_regenerated';
    public const TWO_FACTOR_FAILED = 'two_factor_failed';
    public const TWO_FACTOR_LOCKED = 'two_factor_locked';
    public const USER_INVITED = 'user_invited';
    public const USER_UPDATED = 'user_updated';
    public const USER_BLOCKED = 'user_blocked';
    public const USER_UNBLOCKED = 'user_unblocked';
    public const USER_REMOVED = 'user_removed';
    public const ROLE_CREATED = 'role_created';
    public const ROLE_UPDATED = 'role_updated';
    public const ROLE_REMOVED = 'role_removed';
    public const API_KEY_CREATED = 'api_key_created';
    public const API_KEY_REVOKED = 'api_key_revoked';

    public function __construct(
        private readonly LoggerInterface $logger,
        private readonly Access $access,
        private readonly RequestStack $requests,
        #[Autowire(param: 'kernel.secret')]
        private readonly string $secret,
    ) {
    }

    /** @param array<string, scalar|list<scalar>|null> $context facts without secrets and personal data (a role key, a key id, a reason) */
    public function record(string $event, ?User $target = null, array $context = [], ?User $actor = null): void
    {
        $actor ??= $this->access->user();
        $request = $this->requests->getCurrentRequest();
        $ip = $request?->getClientIp();
        $hash = null !== $ip && '' !== \trim($this->secret) ? \hash_hmac('sha256', $ip, $this->secret) : null;
        $base = [
            'event' => $event,
            'actor' => $actor?->id,
            'target' => $target?->id,
            'ip' => $hash,
            'source' => null === $request ? 'cli' : 'http',
        ];
        $level = match ($event) {
            self::SIGN_IN_FAILED, self::TWO_FACTOR_FAILED, self::TWO_FACTOR_LOCKED => LogLevel::WARNING,
            default => LogLevel::INFO,
        };
        $this->logger->log($level, 'Security event: {event}', $base + $context);
    }
}
