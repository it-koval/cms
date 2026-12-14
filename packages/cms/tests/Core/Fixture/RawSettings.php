<?php

declare(strict_types=1);

namespace Itk\Cms\Tests\Core\Fixture;

use Itk\Cms\Field\Repeater;
use Itk\Cms\Field\Text;
use Itk\Cms\Field\Textarea;
use Itk\Cms\Resource\SettingsResource;

/** @internal */
final class RawSettings extends SettingsResource
{
    public function key(): string
    {
        return 'test_raw_settings';
    }

    public function title(): string
    {
        return 'Test raw settings';
    }

    public function fields(): iterable
    {
        yield Textarea::make('Code', 'testRawCode')->raw();
        yield Text::make('Plain', 'testRawPlain');
        yield Repeater::make('Items', 'testRawItems')->fields(
            Text::make('Name', 'name'),
            Textarea::make('Code', 'code')->raw(),
        );
    }
}
