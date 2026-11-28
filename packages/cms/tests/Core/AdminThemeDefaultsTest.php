<?php

declare(strict_types=1);

namespace Itk\Cms\Tests\Core;

use Doctrine\ORM\EntityManagerInterface;
use Itk\Cms\Admin\Theme\AdminTheme;
use Itk\Cms\Admin\Theme\Color;
use Itk\Cms\Admin\Theme\Palette;
use Itk\Cms\Entity\Setting;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;

/**
 * Встроенная палитра админки (admin/src/styles/tokens.css) совпадает с тем, что сервер считает для темы по умолчанию: ту же фикстуру читает vitest-тест tokens.test.js.
 * Плюс цвет бренда как текст читается и на фоне страницы (--ground), где стоят текстовые кнопки и ссылки вне карточек.
 */
final class AdminThemeDefaultsTest extends KernelTestCase
{
    private const FIXTURE = __DIR__ . '/../Fixtures/admin-theme-defaults.json';

    private function theme(): AdminTheme
    {
        $em = self::getContainer()->get(EntityManagerInterface::class);

        return new AdminTheme($em, $em->getRepository(Setting::class), ['brand' => '#0B5D80', 'accent' => '#C8217A', 'radius' => 6, 'logo' => null]);
    }

    #[Test]
    public function varsOfTheDefaultThemeAreTheFixtureOfTheBuiltInPalette(): void
    {
        self::bootKernel();
        $fixture = \json_decode((string) \file_get_contents(self::FIXTURE), true, 512, \JSON_THROW_ON_ERROR);
        self::assertIsArray($fixture);
        $vars = $this->theme()->vars(AdminTheme::DEFAULTS);
        \ksort($fixture);
        \ksort($vars);

        // ключ — имя переменной, значение — строка; при расхождении тест показывает JSON для файла фикстуры
        self::assertSame($fixture, $vars, "Фикстура admin-theme-defaults.json устарела. Нужное содержимое:\n" . \json_encode($vars, \JSON_PRETTY_PRINT | \JSON_UNESCAPED_SLASHES));
    }

    /** @return iterable<string, array{string, string}> */
    public static function looks(): iterable
    {
        yield 'standard' => ['#0B5D80', '#C8217A'];
        yield 'yellow' => ['#FFD400', '#6A1B9A'];
        yield 'light blue' => ['#7FC8F8', '#D81B60'];
        yield 'light green' => ['#8BC34A', '#D81B60'];
        yield 'orange' => ['#E8590C', '#00796B'];
        yield 'near black' => ['#14181C', '#F9A825'];
    }

    #[Test]
    #[DataProvider('looks')]
    public function brandTextReadsOnWhiteTheTintAndThePageBackground(string $brand, string $accent): void
    {
        self::bootKernel();
        $vars = $this->theme()->vars(['brand' => $brand, 'accent' => $accent, 'radius' => 6]);

        foreach (['--brand-text', '--brand-text-d'] as $name) {
            foreach ([Palette::WHITE, $vars['--cy-50'], Palette::GROUND] as $surface) {
                self::assertGreaterThanOrEqual(4.5, Color::contrast($vars[$name], $surface), $name . ' on ' . $surface . ' for the brand ' . $brand);
            }
        }
    }

    /** Светлые бренды разных оттенков: именно у них текст бренда, затемнённый ровно до 4.5 на белом и на тоне 50, на фоне страницы выходил чуть ниже 4.5. */
    #[Test]
    public function brandTextReadsOnThePageBackgroundForLightBrandsOfAnyHue(): void
    {
        self::bootKernel();
        $theme = $this->theme();
        $checked = 0;
        foreach ([0.72, 0.8, 0.9] as $lightness) {
            foreach ([0.03, 0.08, 0.14] as $chroma) {
                for ($hue = 0; $hue < 360; $hue += 15) {
                    $brand = Color::fromOklch($lightness, $chroma, (float) $hue);
                    $vars = $theme->vars(['brand' => $brand, 'accent' => '#C8217A', 'radius' => 6]);
                    foreach (['--brand-text', '--brand-text-d'] as $name) {
                        self::assertGreaterThanOrEqual(4.5, Color::contrast($vars[$name], Palette::GROUND), $name . ' on the page background for the brand ' . $brand);
                        ++$checked;
                    }
                }
            }
        }
        self::assertSame(432, $checked);
    }
}
