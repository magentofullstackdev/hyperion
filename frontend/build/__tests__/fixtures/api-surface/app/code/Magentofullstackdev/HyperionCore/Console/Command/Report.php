<?php
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Console\Command;

use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputOption;

class Report extends Command
{
    protected function configure(): void
    {
        $this->setName('hyperion:fixture:report');
        $this->addOption('limit', 'l', InputOption::VALUE_REQUIRED, 'How many rows');
    }
}
