<?php

declare(strict_types=1);

namespace Itk\Cms\Tests\Core;

use Doctrine\DBAL\Connection;
use Doctrine\ORM\EntityManagerInterface;
use Doctrine\ORM\Tools\Event\GenerateSchemaEventArgs;
use Doctrine\ORM\Tools\SchemaTool;
use Itk\Cms\KnowledgeBase\KnowledgeBaseSchemaListener;
use PHPUnit\Framework\Attributes\Test;
use Symfony\Bundle\FrameworkBundle\Console\Application;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;
use Symfony\Component\Console\Input\ArrayInput;
use Symfony\Component\Console\Output\BufferedOutput;

final class KnowledgeBaseSchemaListenerTest extends KernelTestCase
{
    private EntityManagerInterface $em;

    protected function setUp(): void
    {
        self::bootKernel();
        $this->em = self::getContainer()->get(EntityManagerInterface::class);
    }

    protected function tearDown(): void
    {
        $this->em->clear();
        parent::tearDown();
    }

    #[Test]
    public function withTheTablesInTheDatabaseTheExpectedSchemaHasThem(): void
    {
        $schema = (new SchemaTool($this->em))->getSchemaFromMetadata($this->em->getMetadataFactory()->getAllMetadata());

        self::assertTrue($schema->hasTable('itk_kb_chunk'));
        self::assertTrue($schema->hasTable('itk_kb_document'));
    }

    #[Test]
    public function withoutTheTablesTheExpectedSchemaLacksThem(): void
    {
        $this->withoutTables(function (): void {
            $tool = new SchemaTool($this->em);
            $metadata = $this->em->getMetadataFactory()->getAllMetadata();
            $schema = $tool->getSchemaFromMetadata($metadata);

            self::assertFalse($schema->hasTable('itk_kb_chunk'));
            self::assertFalse($schema->hasTable('itk_kb_document'));
            self::assertTrue($schema->hasTable('itk_page'));
            self::assertStringNotContainsString('itk_kb_', \implode("\n", $tool->getUpdateSchemaSql($metadata)));

            $application = new Application(self::$kernel);
            $application->setAutoExit(false);
            $out = new BufferedOutput();
            self::assertSame(0, $application->run(new ArrayInput(['command' => 'doctrine:schema:validate']), $out), $out->fetch());
        });
    }

    #[Test]
    public function withOneTableOnlyTheListenerLeavesTheSchemaAlone(): void
    {
        $this->withoutTables(function (): void {
            $schema = (new SchemaTool($this->em))->getSchemaFromMetadata($this->em->getMetadataFactory()->getAllMetadata());

            self::assertTrue($schema->hasTable('itk_kb_chunk'));
            self::assertTrue($schema->hasTable('itk_kb_document'));
        }, false);
    }

    #[Test]
    public function aBrokenConnectionLeavesTheSchemaAlone(): void
    {
        $db = $this->createStub(Connection::class);
        $db->method('fetchOne')->willThrowException(new \RuntimeException('Database is unavailable.'));
        $em = $this->createStub(EntityManagerInterface::class);
        $em->method('getConnection')->willReturn($db);
        $schema = (new SchemaTool($this->em))->getSchemaFromMetadata($this->em->getMetadataFactory()->getAllMetadata());
        $event = new GenerateSchemaEventArgs($em, $schema);

        (new KnowledgeBaseSchemaListener())->postGenerateSchema($event);

        self::assertSame($schema, $event->getSchema());
        self::assertTrue($event->getSchema()->hasTable('itk_kb_chunk'));
        self::assertTrue($event->getSchema()->hasTable('itk_kb_document'));
    }

    /** @param callable(): void $test */
    private function withoutTables(callable $test, bool $dropDocument = true): void
    {
        $db = $this->em->getConnection();
        $db->beginTransaction();
        try {
            $db->executeStatement('DROP TABLE itk_kb_chunk');
            if ($dropDocument) {
                $db->executeStatement('DROP TABLE itk_kb_document');
            }
            $test();
        } finally {
            $db->rollBack();
            $this->em->clear();
        }
    }
}
