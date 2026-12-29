<?php
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\ViewModel;

/**
 * @api
 */
class Icon
{
    public function render(string $name): string
    {
        return $name;
    }
}
