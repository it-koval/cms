<?php

declare(strict_types=1);

namespace Itk\Cms\Tests\Core\Fixture;

use Doctrine\DBAL\Connection;
use Itk\Cms\Notification\Notification;
use Itk\Cms\Notification\NotificationChannelInterface;

final class TransactionProbeChannel implements NotificationChannelInterface
{
    public static ?Connection $connection = null;
    public static ?bool $active = null;
    public static ?int $level = null;

    public function name(): string
    {
        return 'probe';
    }

    public function supports(Notification $notification): bool
    {
        return Notification::REQUEST_NEW === $notification->type;
    }

    public function send(Notification $notification): void
    {
        self::$active = self::$connection?->isTransactionActive();
        self::$level = self::$connection?->getTransactionNestingLevel();
    }
}
