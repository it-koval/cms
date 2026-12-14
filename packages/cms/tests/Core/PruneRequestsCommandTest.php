<?php

declare(strict_types=1);

namespace Itk\Cms\Tests\Core;

use Doctrine\DBAL\Connection;
use Doctrine\ORM\EntityManagerInterface;
use Itk\Cms\Entity\Request;
use Itk\Cms\I18n\I18n;
use Itk\Cms\Request\RequestRetention;
use Itk\Cms\Tests\App\TestKernel;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use Symfony\Bundle\FrameworkBundle\Console\Application;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Tester\CommandTester;
use Symfony\Component\HttpKernel\KernelInterface;

final class PruneRequestsCommandTest extends KernelTestCase
{
    private ?Connection $db = null;
    private string $form;

    /** @param array<string, mixed> $options */
    protected static function createKernel(array $options = []): KernelInterface
    {
        return new TestKernel('test', true, framework: $options['framework'] ?? []);
    }

    protected function tearDown(): void
    {
        $this->db?->rollBack();
        parent::tearDown();
    }

    #[Test]
    public function itRequiresDays(): void
    {
        $tester = $this->withOldRequest();
        foreach ([null, '0', '-5', 'abc', '1.5', ''] as $days) {
            self::assertSame(Command::INVALID, $tester->execute(null === $days ? [] : ['--days' => $days]));
            self::assertStringContainsString(I18n::t('ops.prune_option_positive', ['name' => 'days']), $tester->getDisplay());
            self::assertSame(1, $this->remaining());
        }
    }

    #[Test]
    public function dryRunPrintsTheCountsAndDeletesNothing(): void
    {
        $tester = $this->withOldRequest();
        $expected = $this->summary('ops.prune_requests_would');
        self::assertSame(Command::SUCCESS, $tester->execute(['--days' => '30', '--dry-run' => true]));
        self::assertStringContainsString($expected, (string) \preg_replace('/\s+/u', ' ', $tester->getDisplay()));
        self::assertSame(1, $this->remaining());
    }

    #[Test]
    public function realRunDeletesAndSaysSo(): void
    {
        $tester = $this->withOldRequest();
        $expected = $this->summary('ops.prune_requests_done');
        self::assertSame(Command::SUCCESS, $tester->execute(['--days' => '30']));
        self::assertStringContainsString($expected, (string) \preg_replace('/\s+/u', ' ', $tester->getDisplay()));
        self::assertSame(0, $this->remaining());
    }

    #[Test]
    #[DataProvider('consoleLocales')]
    public function descriptionAndOptionsFollowTheConsoleLocale(string $locale): void
    {
        self::bootKernel(['framework' => ['default_locale' => $locale]]);
        $command = (new Application(self::$kernel))->find('itk:requests:prune');
        self::assertSame(I18n::t('ops.cmd_prune_requests_description'), $command->getDescription());
        self::assertSame(I18n::t('ops.prune_requests_days_option'), $command->getDefinition()->getOption('days')->getDescription());
        self::assertNull($command->getDefinition()->getOption('days')->getDefault());
        self::assertSame(I18n::t('ops.prune_dry_run_option'), $command->getDefinition()->getOption('dry-run')->getDescription());
    }

    /** @return iterable<string, array{string}> */
    public static function consoleLocales(): iterable
    {
        foreach (['en', 'ru', 'kk'] as $locale) {
            yield $locale => [$locale];
        }
    }

    private function withOldRequest(): CommandTester
    {
        self::bootKernel();
        $em = self::getContainer()->get(EntityManagerInterface::class);
        $this->db = $em->getConnection();
        $this->db->beginTransaction();
        $this->form = 'ret-test-' . \bin2hex(\random_bytes(6));
        $request = new Request($this->form);
        $request->createdAt = new \DateTimeImmutable('-100 days');
        $em->persist($request);
        $em->flush();

        return new CommandTester((new Application(self::$kernel))->find('itk:requests:prune'));
    }

    private function remaining(): int
    {
        return (int) $this->db->fetchOne('SELECT COUNT(*) FROM itk_request WHERE form_key = ?', [$this->form]);
    }

    private function summary(string $key): string
    {
        $counts = self::getContainer()->get(RequestRetention::class)->prune(30, true);

        return I18n::t($key, ['count' => $counts['removed'], 'kept' => $counts['kept']]);
    }
}
