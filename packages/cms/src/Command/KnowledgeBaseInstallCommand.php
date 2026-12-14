<?php

declare(strict_types=1);

namespace Itk\Cms\Command;

use Doctrine\DBAL\Connection;
use Doctrine\DBAL\Exception;
use Itk\Cms\I18n\I18n;
use Itk\Cms\KnowledgeBase\KnowledgeBaseSchema;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Output\OutputInterface;
use Symfony\Component\Console\Style\SymfonyStyle;

/** @internal */
#[AsCommand(name: 'itk:knowledge-base:install', description: 'ops.cmd_knowledge_base_install_description')]
final class KnowledgeBaseInstallCommand extends Command
{
    public function __construct(private readonly Connection $db)
    {
        parent::__construct();
    }

    protected function execute(InputInterface $input, OutputInterface $output): int
    {
        $io = new SymfonyStyle($input, $output);
        $count = KnowledgeBaseSchema::tableCount($this->db);
        if (2 === $count) {
            $io->success(I18n::t('ops.knowledge_base_install_exists'));

            return Command::SUCCESS;
        }
        if (1 === $count) {
            $io->error(I18n::t('ops.knowledge_base_install_partial'));

            return Command::FAILURE;
        }

        $version = KnowledgeBaseSchema::serverVersion($this->db);
        if (null === $version) {
            $io->error(I18n::t('ops.knowledge_base_install_no_pgvector'));

            return Command::FAILURE;
        }
        if (\version_compare($version, KnowledgeBaseSchema::MIN_VERSION, '<')) {
            $io->error(I18n::t('ops.knowledge_base_install_old_pgvector', ['version' => $version]));

            return Command::FAILURE;
        }

        try {
            $this->db->transactional(static function (Connection $c): void {
                foreach (KnowledgeBaseSchema::statements() as $sql) {
                    $c->executeStatement($sql);
                }
            });
        } catch (Exception $e) {
            $io->error(I18n::t('ops.knowledge_base_install_failed', ['reason' => $e->getMessage()]));

            return Command::FAILURE;
        }
        $io->success(I18n::t('ops.knowledge_base_install_done'));

        return Command::SUCCESS;
    }
}
