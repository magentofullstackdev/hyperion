<?php
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\ViewModel;

class Partial
{
    /**
     * @api
     */
    public function isEnabled(): bool
    {
        return true;
    }

    public function internals(): array
    {
        return [];
    }
}
