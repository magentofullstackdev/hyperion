<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\Setup\Patch\Data;

use Magento\Catalog\Model\Product;
use Magento\Eav\Model\Entity\Attribute\ScopedAttributeInterface;
use Magento\Eav\Setup\EavSetupFactory;
use Magento\Framework\Setup\ModuleDataSetupInterface;
use Magento\Framework\Setup\Patch\DataPatchInterface;
use Magento\Framework\Setup\Patch\PatchRevertableInterface;
use Magentofullstackdev\HyperionDelivery\ViewModel\DeliveryEstimate;

/**
 * The `hyperion_handling_days` product attribute: dispatch days between the
 * order and the dispatch of this product, replacing the handling days of
 * the dispatch calendar in the product page delivery estimate. Global
 * scope, optional, in the "Hyperion" group of every attribute set.
 */
class AddHandlingDaysAttribute implements DataPatchInterface, PatchRevertableInterface
{
    /**
     * @param ModuleDataSetupInterface $moduleDataSetup
     * @param EavSetupFactory $eavSetupFactory
     */
    public function __construct(
        private readonly ModuleDataSetupInterface $moduleDataSetup,
        private readonly EavSetupFactory $eavSetupFactory
    ) {
    }

    /**
     * @return string[]
     */
    public static function getDependencies(): array
    {
        return [];
    }

    /**
     * @return string[]
     */
    public function getAliases(): array
    {
        return [];
    }

    /**
     * @return $this
     */
    public function apply(): self
    {
        $setup = $this->eavSetupFactory->create(['setup' => $this->moduleDataSetup]);
        $setup->addAttribute(Product::ENTITY, DeliveryEstimate::HANDLING_DAYS_ATTRIBUTE, [
            'type' => 'int',
            'label' => 'Handling Days',
            'input' => 'text',
            'frontend_class' => 'validate-digits',
            'required' => false,
            'sort_order' => 30,
            'global' => ScopedAttributeInterface::SCOPE_GLOBAL,
            'group' => 'Hyperion',
            'user_defined' => true,
            'visible' => true,
            'visible_on_front' => false,
            'used_in_product_listing' => false,
            'searchable' => false,
            'filterable' => false,
            'comparable' => false,
            'unique' => false,
            'note' => 'Dispatch days between the order and the dispatch of this product, for the delivery estimate of the product page. Empty: the handling days of the dispatch calendar.',
        ]);

        return $this;
    }

    /**
     * @return void
     */
    public function revert(): void
    {
        $setup = $this->eavSetupFactory->create(['setup' => $this->moduleDataSetup]);
        $setup->removeAttribute(Product::ENTITY, DeliveryEstimate::HANDLING_DAYS_ATTRIBUTE);
    }
}
