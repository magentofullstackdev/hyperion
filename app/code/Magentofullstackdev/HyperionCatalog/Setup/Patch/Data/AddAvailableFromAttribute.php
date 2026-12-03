<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalog\Setup\Patch\Data;

use Magento\Catalog\Model\Product;
use Magento\Eav\Model\Entity\Attribute\Backend\Datetime;
use Magento\Eav\Model\Entity\Attribute\ScopedAttributeInterface;
use Magento\Eav\Setup\EavSetupFactory;
use Magento\Framework\Setup\ModuleDataSetupInterface;
use Magento\Framework\Setup\Patch\DataPatchInterface;
use Magento\Framework\Setup\Patch\PatchRevertableInterface;
use Magentofullstackdev\HyperionCatalog\ViewModel\Stock;

/**
 * The `hyperion_available_from` product attribute: the first day a product
 * ships. While that day is in the future (store time zone) a saleable
 * product is a preorder (ViewModel\Stock::getAvailability()). Global scope,
 * optional, in the "Hyperion" group of every attribute set. It is used in
 * product listings so the variants of a configurable product, which core
 * loads with the listing attributes only, carry it too.
 */
class AddAvailableFromAttribute implements DataPatchInterface, PatchRevertableInterface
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
        $setup->addAttribute(Product::ENTITY, Stock::AVAILABLE_FROM_ATTRIBUTE, [
            'type' => 'datetime',
            'label' => 'Available From',
            'input' => 'date',
            'backend' => Datetime::class,
            'required' => false,
            'sort_order' => 20,
            'global' => ScopedAttributeInterface::SCOPE_GLOBAL,
            'group' => 'Hyperion',
            'user_defined' => true,
            'visible' => true,
            'visible_on_front' => false,
            'used_in_product_listing' => true,
            'searchable' => false,
            'filterable' => false,
            'comparable' => false,
            'unique' => false,
            'note' => 'While this day is in the future the product page shows "Preorder: available from" with the date, for a product that can be bought.',
        ]);

        return $this;
    }

    /**
     * @return void
     */
    public function revert(): void
    {
        $setup = $this->eavSetupFactory->create(['setup' => $this->moduleDataSetup]);
        $setup->removeAttribute(Product::ENTITY, Stock::AVAILABLE_FROM_ATTRIBUTE);
    }
}
