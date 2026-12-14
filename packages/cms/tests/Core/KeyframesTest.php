<?php

declare(strict_types=1);

namespace Itk\Cms\Tests\Core;

use Itk\Cms\CriticalCss\Model\Keyframes;
use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\TestCase;

/** @internal */
final class KeyframesTest extends TestCase
{
    #[Test]
    public function appendsTheKeyframesNamedByTheRules(): void
    {
        self::assertSame(
            '@keyframes spin{from{x:1}to{x:2}}',
            Keyframes::for('.a{animation:spin 1s linear infinite}', '@keyframes spin{from{x:1}to{x:2}}@keyframes other{from{x:1}}'),
        );
    }

    #[Test]
    public function takesWebkitVariantsAndEverySameNamedBlockInSourceOrder(): void
    {
        $source = '@-webkit-keyframes fade{from{x:1}}@keyframes fade{from{x:1}}';

        self::assertSame($source, Keyframes::for('.a{-webkit-animation-name:fade}', $source));
    }

    #[Test]
    public function readsEveryTokenOfTheValueAndSkipsNumbersAndCustomProperties(): void
    {
        self::assertSame(
            '@keyframes pulse{from{x:1}}',
            Keyframes::for(
                '.a{animation:var(--a) .5s, pulse 2s ease 0.3s, 2}',
                '@keyframes --a{from{x:2}}@keyframes .5s{from{x:3}}@keyframes 2s{from{x:4}}@keyframes 0.3s{from{x:5}}@keyframes 2{from{x:6}}@keyframes pulse{from{x:1}}',
            ),
        );
    }

    #[Test]
    public function unquotesNames(): void
    {
        self::assertSame('@keyframes "spin"{from{x:1}}', Keyframes::for('.a{animation-name:"spin"}', '@keyframes "spin"{from{x:1}}'));
        self::assertSame("@keyframes 'spin'{from{x:1}}", Keyframes::for(".a{animation-name:'spin'}", "@keyframes 'spin'{from{x:1}}"));
    }

    #[Test]
    public function ignoresOtherAnimationProperties(): void
    {
        self::assertSame('', Keyframes::for('.a{animation-delay:spin}', '@keyframes spin{from{x:1}}'));
    }

    #[Test]
    public function namesAreCaseSensitive(): void
    {
        self::assertSame('', Keyframes::for('.a{animation-name:Spin}', '@keyframes spin{from{x:1}}'));
        self::assertSame('', Keyframes::for('.a{animation-name:spin}', '@keyframes Spin{from{x:1}}'));
    }

    #[Test]
    public function doesNotRepeatWhatTheCriticalCssAlreadyHas(): void
    {
        self::assertSame('', Keyframes::for('.a{animation:spin 1s}@keyframes spin{from{x:1}}', '@keyframes spin{from{x:1}}'));
    }

    #[Test]
    public function ignoresKeyframesInsideMediaOfTheSource(): void
    {
        self::assertSame('', Keyframes::for('.a{animation:spin 1s}', '@media print{@keyframes spin{from{x:1}}}'));
        self::assertSame('', Keyframes::for('.a{animation:spin 1s}', '@layer motion{@keyframes spin{from{x:1}}}'));
    }

    #[Test]
    public function ignoresNamesFromCustomProperties(): void
    {
        self::assertSame('', Keyframes::for('.a{--anim:spin}.b{animation:var(--anim)}', '@keyframes spin{from{x:1}}'));
    }

    #[Test]
    public function returnsNothingForABrokenSource(): void
    {
        self::assertSame('', Keyframes::for('.a{animation:spin 1s}', '@keyframes spin{from{x:1}}.b{x:'));
    }

    #[Test]
    public function returnsNothingWithoutAnimations(): void
    {
        self::assertSame('', Keyframes::for('.a{x:1}', '@keyframes spin{from{x:1}}'));
    }
}
