<?php

declare(strict_types=1);

namespace Itk\Cms\Event;

use Itk\Cms\Entity\Request;

/**
 * After a request is saved and the transaction of the CMS is committed (an outer transaction of the caller may still be open).
 * For a CRM or another system of the site. A listener exception is logged and does not change the answer to the visitor; put slow work on a Messenger queue.
 * Not dispatched for a repeat that was not saved again.
 */
final class RequestSubmitted
{
    public function __construct(public readonly Request $request)
    {
    }
}
