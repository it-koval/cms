<?php

declare(strict_types=1);

namespace Itk\Cms\Event;

/**
 * Before a request is saved: the fields passed validation, nothing is stored yet. Use it for a captcha or an anti-spam check of the site.
 * `input` is everything the visitor sent (the captcha token included), `data` the cleaned values of the form fields, `meta` ip, url and locale.
 * Call reject() to refuse the request with HTTP 422. Any other exception of a listener is logged and the request is accepted.
 * Not dispatched for a repeat of a request already saved, a closed form, a honeypot hit, the rate limit or field errors.
 */
final class RequestSubmitting
{
    /** @var array{message: string, errors: array<string, string>}|null */
    private ?array $rejection = null;

    /**
     * @param array<string, mixed> $input
     * @param array<string, string|bool> $data
     * @param array{ip: ?string, url: ?string, locale: string} $meta
     */
    public function __construct(
        public readonly string $form,
        public readonly array $input,
        public readonly array $data,
        public readonly array $meta,
    ) {
    }

    /** @param array<string, string> $errors field => message */
    public function reject(string $message, array $errors = []): void
    {
        $this->rejection ??= ['message' => $message, 'errors' => $errors];
    }

    /**
     * @return array{message: string, errors: array<string, string>}|null
     *
     * @internal
     */
    public function rejection(): ?array
    {
        return $this->rejection;
    }
}
