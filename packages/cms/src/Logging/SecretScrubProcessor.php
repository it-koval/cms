<?php

declare(strict_types=1);

namespace Itk\Cms\Logging;

use Monolog\LogRecord;
use Monolog\Processor\ProcessorInterface;

/**
 * Scrubs credentials and PostgreSQL DETAIL from messages and recursively from context and extra.
 * If any exception in a chain carries a secret, ScrubbedThrowable preserves the classes, cleaned messages and locations.
 * Its string form omits the original stack traces because arguments can contain secrets.
 * Registered by the bundle when Monolog is installed (config/services.php), with the tag `monolog.processor`.
 *
 * @internal
 */
final class SecretScrubProcessor implements ProcessorInterface
{
    public function __invoke(LogRecord $record): LogRecord
    {
        return $record->with(
            message: $this->scrubString($record->message),
            context: $this->scrub($record->context),
            extra: $this->scrub($record->extra),
        );
    }

    private function scrubString(string $s): string
    {
        return SecretScrubber::scrub($s);
    }

    /**
     * @param array<array-key, mixed> $data
     *
     * @return array<array-key, mixed>
     */
    private function scrub(array $data): array
    {
        foreach ($data as $k => $v) {
            if (\is_string($v)) {
                $data[$k] = $this->scrubString($v);
            } elseif (\is_array($v)) {
                $data[$k] = $this->scrub($v);
            } elseif ($v instanceof \Throwable) {
                $data[$k] = $this->scrubThrowable($v);
            }
        }

        return $data;
    }

    private function scrubThrowable(\Throwable $e): \Throwable
    {
        if (!$this->carriesSecret($e)) {
            return $e;
        }
        $previous = $e->getPrevious();

        return new ScrubbedThrowable(
            $e::class,
            $this->scrubString($e->getMessage()),
            \is_int($e->getCode()) ? $e->getCode() : 0,
            $e->getFile(),
            $e->getLine(),
            null === $previous ? null : $this->scrubThrowable($previous),
            $this->scrubbedText($e),
        );
    }

    /** The string form without the trace (its arguments may hold the secret): `Class: message in file:line` for each link of the chain, the innermost first, joined with "\n\nNext " like Throwable::__toString(). */
    private function scrubbedText(\Throwable $e): string
    {
        $parts = [];
        $link = $e;
        for ($i = 0; null !== $link && $i < 20; $link = $link->getPrevious(), ++$i) {
            \array_unshift($parts, $link::class . ': ' . $this->scrubString($link->getMessage()) . ' in ' . $link->getFile() . ':' . $link->getLine());
        }

        return \implode("\n\nNext ", $parts);
    }

    /** Check messages and string representations, including the traces, for secrets. */
    private function carriesSecret(\Throwable $e): bool
    {
        for ($i = 0; null !== $e && $i < 20; $e = $e->getPrevious(), ++$i) {
            if ($e->getMessage() !== SecretScrubber::scrub($e->getMessage()) || (string) $e !== SecretScrubber::scrub((string) $e)) {
                return true;
            }
        }

        return false;
    }
}
