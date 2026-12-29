<?php
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Setup\Patch\Data;

use Magento\Catalog\Model\Product;

class AddLevel
{
    private const CODE = 'hyperion_level';

    public function apply(): void
    {
        $this->eavSetup->addAttribute(Product::ENTITY, self::CODE, ['type' => 'int']);
    }
}
