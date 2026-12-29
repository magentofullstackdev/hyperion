<?php
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Controller\Header;

class State
{
    public function execute(): void
    {
        $this->response->setHeader('X-Hyperion-Fixture', '1');
    }
}
