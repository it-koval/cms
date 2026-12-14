<?php

declare(strict_types=1);

namespace Itk\Cms\Command;

use Itk\Cms\I18n\I18n;
use Itk\Cms\Request\RequestRetention;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Input\InputOption;
use Symfony\Component\Console\Output\OutputInterface;
use Symfony\Component\Console\Style\SymfonyStyle;

/** @internal */
#[AsCommand(name: 'itk:requests:prune', description: 'ops.cmd_prune_requests_description')]
final class PruneRequestsCommand extends Command
{
    public function __construct(private readonly RequestRetention $retention)
    {
        parent::__construct();
    }

    protected function configure(): void
    {
        $this
            ->addOption('days', null, InputOption::VALUE_REQUIRED, I18n::t('ops.prune_requests_days_option'))
            ->addOption('dry-run', null, InputOption::VALUE_NONE, I18n::t('ops.prune_dry_run_option'));
    }

    protected function execute(InputInterface $input, OutputInterface $output): int
    {
        $io = new SymfonyStyle($input, $output);
        $days = $input->getOption('days');
        if (null === $days || !\ctype_digit((string) $days) || (int) $days < 1) {
            $io->error(I18n::t('ops.prune_option_positive', ['name' => 'days']));

            return Command::INVALID;
        }
        $dry = (bool) $input->getOption('dry-run');
        $r = $this->retention->prune((int) $days, $dry);
        $io->success(I18n::t($dry ? 'ops.prune_requests_would' : 'ops.prune_requests_done', ['count' => $r['removed'], 'kept' => $r['kept']]));

        return Command::SUCCESS;
    }
}
