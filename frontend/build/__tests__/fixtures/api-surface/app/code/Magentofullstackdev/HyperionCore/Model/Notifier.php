<?php
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Model;

use Magento\Framework\Event\ManagerInterface;

class Notifier
{
    public const EVENT_DONE = 'hyperion_fixture_done';

    public function __construct(private readonly ManagerInterface $eventManager)
    {
    }

    public function notify(): void
    {
        $this->eventManager->dispatch(self::EVENT_DONE, ['notifier' => $this]);
        $this->eventManager->dispatch('controller_action_predispatch');
    }
}
