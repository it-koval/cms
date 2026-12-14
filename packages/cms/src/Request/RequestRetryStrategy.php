<?php

declare(strict_types=1);

namespace Itk\Cms\Request;

use Itk\Cms\IndexNow\Model\PingIndexNow;
use Itk\Cms\Mail\SendMail;
use Itk\Cms\Media\GenerateImageVariants;
use Symfony\Component\Messenger\Envelope;
use Symfony\Component\Messenger\Retry\MultiplierRetryStrategy;
use Symfony\Component\Messenger\Retry\RetryStrategyInterface;

/** @internal The default async transport serves site requests (3 retries from 1 minute), letters, IndexNow pings and image copies (5 retries from 1 minute, x3), and other jobs (Symfony defaults). */
final class RequestRetryStrategy implements RetryStrategyInterface
{
    private readonly RetryStrategyInterface $requests;
    private readonly RetryStrategyInterface $background;
    private readonly RetryStrategyInterface $default;

    public function __construct()
    {
        $this->requests = new MultiplierRetryStrategy(delayMilliseconds: 60000, multiplier: 2, jitter: 0);
        $this->background = new MultiplierRetryStrategy(maxRetries: 5, delayMilliseconds: 60000, multiplier: 3, jitter: 0); // 1, 3, 9, 27, 81 minutes
        $this->default = new MultiplierRetryStrategy(multiplier: 2); // Symfony Framework's default transport strategy
    }

    public function isRetryable(Envelope $message, ?\Throwable $throwable = null): bool
    {
        return $this->forMessage($message)->isRetryable($message, $throwable);
    }

    public function getWaitingTime(Envelope $message, ?\Throwable $throwable = null): int
    {
        return $this->forMessage($message)->getWaitingTime($message, $throwable);
    }

    private function forMessage(Envelope $message): RetryStrategyInterface
    {
        return match (true) {
            $message->getMessage() instanceof SendRequestNotification => $this->requests,
            $message->getMessage() instanceof SendMail, $message->getMessage() instanceof PingIndexNow, $message->getMessage() instanceof GenerateImageVariants => $this->background,
            default => $this->default,
        };
    }
}
