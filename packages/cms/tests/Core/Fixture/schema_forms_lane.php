<?php

declare(strict_types=1);

use Itk\Cms\Schema\Field;
use Itk\Cms\Schema\SchemaBuilder;

$site = require __DIR__ . '/../../App/config/schema.php';

return static function (SchemaBuilder $s) use ($site): void {
    $site($s);
    $s->form('lane_open', 'Lane open')->fields(
        Field::text('phone', 'Phone')->max(32),
        Field::text('note', 'Note')->max(200),
    );
    $s->form('lane_closed', 'Lane closed')->fields(
        Field::text('phone', 'Phone')->max(32),
        Field::text('note', 'Note')->max(200),
    )->closed();
};
