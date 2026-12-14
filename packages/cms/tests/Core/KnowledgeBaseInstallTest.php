<?php

declare(strict_types=1);

namespace Itk\Cms\Tests\Core;

use Doctrine\DBAL\Connection;
use Doctrine\DBAL\Exception\TableNotFoundException;
use Doctrine\DBAL\Schema\Schema;
use Doctrine\ORM\EntityManagerInterface;
use Itk\Cms\Command\KnowledgeBaseInstallCommand;
use Itk\Cms\Health\HealthResult;
use Itk\Cms\Health\KnowledgeBaseHealthCheck;
use Itk\Cms\I18n\I18n;
use Itk\Cms\KnowledgeBase\KnowledgeBaseOptions;
use Itk\Cms\KnowledgeBase\KnowledgeBaseSchema;
use Itk\Cms\KnowledgeBase\KnowledgeSearch;
use Itk\Cms\KnowledgeBase\Model\KnowledgeBaseUnavailable;
use Itk\Cms\KnowledgeBase\Model\SyncKnowledge;
use Itk\Cms\KnowledgeBase\SyncKnowledgeHandler;
use Itk\Cms\Migrations\Version20261214120000;
use Itk\Cms\Tests\App\FakeEmbedder;
use Itk\Cms\Tests\App\TestKernel;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use Psr\Log\NullLogger;
use Symfony\Bundle\FrameworkBundle\Console\Application;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\ArrayInput;
use Symfony\Component\Console\Output\BufferedOutput;
use Symfony\Component\Console\Tester\CommandTester;
use Symfony\Component\HttpKernel\KernelInterface;
use Symfony\Component\Messenger\Exception\UnrecoverableMessageHandlingException;
use Symfony\Component\Messenger\Handler\Acknowledger;

final class KnowledgeBaseInstallTest extends KernelTestCase
{
    private EntityManagerInterface $em;

    /** @param array<string, mixed> $options */
    protected static function createKernel(array $options = []): KernelInterface
    {
        return new TestKernel('test', true, null, '', [], [], $options['itk'] ?? ['knowledge_base' => ['enabled' => true]]);
    }

    protected function setUp(): void
    {
        self::bootKernel();
        $this->em = self::getContainer()->get(EntityManagerInterface::class);
    }

    protected function tearDown(): void
    {
        $this->em->clear();
        self::getContainer()->get(FakeEmbedder::class)->forget();
        self::getContainer()->get('cache.app')->clear();
        parent::tearDown();
    }

    #[Test]
    public function theNewMigrationCreatesTheTablesWhereTheyAreMissing(): void
    {
        $this->withoutTables(static function (Connection $db): void {
            $migration = new Version20261214120000($db, new NullLogger());
            $migration->up(Schema::editor()->create());
            foreach ($migration->getSql() as $query) {
                $db->executeStatement($query->getStatement());
            }

            self::assertSame(2, KnowledgeBaseSchema::tableCount($db));
            self::assertSame('vector(1536)', $db->fetchOne("SELECT format_type(a.atttypid, a.atttypmod) FROM pg_attribute a WHERE a.attrelid = 'itk_kb_chunk'::regclass AND a.attname = 'embedding'"));

            $application = new Application(self::$kernel);
            $application->setAutoExit(false);
            $out = new BufferedOutput();
            self::assertSame(0, $application->run(new ArrayInput(['command' => 'doctrine:schema:validate']), $out), $out->fetch());
        });
    }

    #[Test]
    public function theNewMigrationDoesNothingWhereTheTablesExist(): void
    {
        $db = $this->em->getConnection();
        self::assertSame(2, KnowledgeBaseSchema::tableCount($db));
        $migration = new Version20261214120000($db, new NullLogger());

        $migration->up(Schema::editor()->create());

        self::assertSame([], $migration->getSql());
    }

    #[Test]
    public function theInstallCommandCreatesTheTables(): void
    {
        $this->withoutTables(function (Connection $db): void {
            $tester = $this->execute('itk:knowledge-base:install');

            self::assertSame(Command::SUCCESS, $tester->getStatusCode(), $tester->getDisplay());
            $this->assertTranslationInOutput('ops.knowledge_base_install_done', $tester);
            self::assertSame(2, KnowledgeBaseSchema::tableCount($db));
        });
    }

    #[Test]
    public function theInstallCommandIsHarmlessWhenTheTablesExist(): void
    {
        $tester = $this->execute('itk:knowledge-base:install');

        self::assertSame(Command::SUCCESS, $tester->getStatusCode(), $tester->getDisplay());
        $this->assertTranslationInOutput('ops.knowledge_base_install_exists', $tester);
        self::assertSame(2, KnowledgeBaseSchema::tableCount($this->em->getConnection()));
    }

    #[Test]
    public function theInstallCommandRefusesHalfDoneTables(): void
    {
        $this->withoutTables(function (Connection $db): void {
            $tester = $this->execute('itk:knowledge-base:install');

            self::assertSame(Command::FAILURE, $tester->getStatusCode());
            $this->assertTranslationInOutput('ops.knowledge_base_install_partial', $tester);
            self::assertSame(1, KnowledgeBaseSchema::tableCount($db));
        }, false);
    }

    /** @return iterable<string, array{string|false, string}> */
    public static function unavailablePgvectorVersions(): iterable
    {
        yield 'not available' => [false, 'ops.knowledge_base_install_no_pgvector'];
        yield 'too old' => ['0.7.4', 'ops.knowledge_base_install_old_pgvector'];
    }

    #[Test]
    #[DataProvider('unavailablePgvectorVersions')]
    public function theInstallCommandReportsAServerWithoutPgvector(string|false $version, string $key): void
    {
        $db = $this->createStub(Connection::class);
        $db->method('fetchOne')->willReturnCallback(static fn (string $sql): string|int|false => \str_contains($sql, 'to_regclass') ? 0 : $version);
        $tester = new CommandTester(new KnowledgeBaseInstallCommand($db));

        $tester->execute([]);

        self::assertSame(Command::FAILURE, $tester->getStatusCode());
        $expected = false === $version ? I18n::t($key) : I18n::t($key, ['version' => $version]);
        self::assertStringContainsString($expected, (string) \preg_replace('/\s+/u', ' ', $tester->getDisplay()));
        if (false !== $version) {
            self::assertStringContainsString($version, $tester->getDisplay());
        }
    }

    #[Test]
    public function healthFailsWithInstructionsWhenTheTablesAreMissing(): void
    {
        $this->withoutTables(static function (Connection $db): void {
            $c = self::getContainer();
            $result = (new KnowledgeBaseHealthCheck($db, $c->get(FakeEmbedder::class), $c->get(KnowledgeBaseOptions::class), null, null))->check();

            self::assertSame(HealthResult::FAIL, $result->status, $result->message);
            self::assertStringContainsString('itk:knowledge-base:install', $result->message);
        });
    }

    #[Test]
    public function syncRefusesWhenTheTablesAreMissing(): void
    {
        $this->withoutTables(function (): void {
            $tester = $this->execute('itk:knowledge-base:sync');

            self::assertSame(Command::FAILURE, $tester->getStatusCode());
            self::assertStringContainsString('itk:knowledge-base:install', $tester->getDisplay());
        });
    }

    #[Test]
    public function searchSaysWhyItIsUnavailable(): void
    {
        $this->withoutTables(static function (): void {
            try {
                self::getContainer()->get(KnowledgeSearch::class)->search('anything');
                self::fail('The search accepted missing knowledge base tables.');
            } catch (KnowledgeBaseUnavailable $e) {
                self::assertStringContainsString('itk:knowledge-base:install', $e->getMessage());
                self::assertInstanceOf(TableNotFoundException::class, $e->getPrevious());
            }
        });
    }

    #[Test]
    public function theWorkerHandlerKeepsTheMessagesInTheFailureTransport(): void
    {
        $this->withoutTables(static function (): void {
            $handler = self::getContainer()->get(SyncKnowledgeHandler::class);
            $errors = [];
            $handler(new SyncKnowledge('page', 'missing-page', 'ru'), new Acknowledger(SyncKnowledgeHandler::class, static function (?\Throwable $e) use (&$errors): void {
                if (null !== $e) {
                    $errors[] = $e;
                }
            }));
            $handler->flush(true);

            self::assertCount(1, $errors);
            self::assertInstanceOf(UnrecoverableMessageHandlingException::class, $errors[0]);
            self::assertStringContainsString('itk:knowledge-base:install', $errors[0]->getMessage());
        });
    }

    /** @param callable(Connection): void $test */
    private function withoutTables(callable $test, bool $dropDocument = true): void
    {
        $db = $this->em->getConnection();
        $db->beginTransaction();
        try {
            $db->executeStatement('DROP TABLE itk_kb_chunk');
            if ($dropDocument) {
                $db->executeStatement('DROP TABLE itk_kb_document');
            }
            $test($db);
        } finally {
            $db->rollBack();
            $this->em->clear();
        }
    }

    private function execute(string $command): CommandTester
    {
        $tester = new CommandTester((new Application(self::$kernel))->find($command));
        $tester->execute([]);

        return $tester;
    }

    private function assertTranslationInOutput(string $key, CommandTester $tester): void
    {
        self::assertStringContainsString(I18n::t($key), (string) \preg_replace('/\s+/u', ' ', $tester->getDisplay()));
    }
}
