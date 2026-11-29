<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
// FPT demo for the cart features live check (e2e/pw-cart-features.mjs --with-fpt). Creates a Fixed Product Tax attribute
// "hyperion_fpt" ("Recycling fee") in every product attribute set, puts 5.00 (US) on product 24-MB01 (Joust Duffle Bag)
// and different amounts on two variants of the configurable MH02 (Teton Pullover Hoodie): 2.00 on the first child by
// SKU, 3.50 on the second, none on the others. Running it again leaves the same state. --remove deletes the attribute
// (its values go with it). The fixture writes no configuration: the script that uses it turns `tax/weee/*` on for its
// run and puts every row back as it found it (on a store checked by hand, set Sales > Tax > Fixed Product Taxes in the
// admin). Reindex prices + flush afterwards. The last line of the output is a JSON summary: whether the attribute
// existed before the run, and the variants with their amount.
// Usage: docker compose cp e2e/fixtures/weee-demo.php php-fpm:/tmp/ then, inside php-fpm as www-data,
//   php /tmp/weee-demo.php /var/www/html [--remove]
declare(strict_types=1);
$root = $argv[1] ?? '/var/www/html';
$remove = in_array('--remove', $argv, true);
require $root . '/app/bootstrap.php';
$bootstrap = \Magento\Framework\App\Bootstrap::create($root, $_SERVER);
$om = $bootstrap->getObjectManager();
$om->get(\Magento\Framework\App\State::class)->setAreaCode('adminhtml');
$attrRepo = $om->get(\Magento\Catalog\Api\ProductAttributeRepositoryInterface::class);
$productRepo = $om->get(\Magento\Catalog\Api\ProductRepositoryInterface::class);
$code = 'hyperion_fpt';
if ($remove) {
    try { $attrRepo->deleteById($code); echo "attribute removed\n"; } catch (\Throwable $e) { echo "attribute: " . $e->getMessage() . "\n"; }
    exit(0);
}
$existed = false;
try {
    $attribute = $attrRepo->get($code);
    $existed = true;
    echo "attribute exists (id {$attribute->getAttributeId()})\n";
} catch (\Magento\Framework\Exception\NoSuchEntityException $e) {
    $eavSetupFactory = $om->get(\Magento\Eav\Setup\EavSetupFactory::class);
    $setup = $eavSetupFactory->create();
    $setup->addAttribute(\Magento\Catalog\Model\Product::ENTITY, $code, [
        'type' => 'static',
        'label' => 'Recycling fee',
        'input' => 'weee',
        'backend' => \Magento\Weee\Model\Attribute\Backend\Weee\Tax::class,
        'frontend' => '',
        'required' => false,
        'global' => \Magento\Eav\Model\Entity\Attribute\ScopedAttributeInterface::SCOPE_GLOBAL,
        'visible' => true,
        'user_defined' => true,
        'group' => 'Product Details',
        'used_in_product_listing' => true,
        'is_used_in_grid' => false,
    ]);
    // The lookup above cached "no such attribute", in this process and in the EAV cache.
    $om->get(\Magento\Framework\App\Cache\TypeListInterface::class)->cleanType('eav');
    $om->get(\Magento\Eav\Model\Config::class)->clear();
    $attribute = $attrRepo->get($code);
    echo "attribute created (id {$attribute->getAttributeId()})\n";
}
$product = $productRepo->get('24-MB01');
$product->setData($code, [['website_id' => 0, 'country' => 'US', 'state' => 0, 'price' => 5.00, 'delete' => '']]);
$productRepo->save($product);
echo "24-MB01 saved with 5.00 FPT (US)\n";

// Two variants of one configurable with different amounts: the product page carries the FPT of each variant.
$variants = [];
try {
    $parent = $productRepo->get('MH02');
    $children = $parent->getTypeInstance()->getUsedProducts($parent);
    usort($children, static fn ($a, $b): int => strcmp((string) $a->getSku(), (string) $b->getSku()));
    foreach (array_slice($children, 0, 2) as $index => $child) {
        $amount = $index === 0 ? 2.00 : 3.50;
        $variant = $productRepo->get((string) $child->getSku(), true, 0, true);
        $variant->setData($code, [['website_id' => 0, 'country' => 'US', 'state' => 0, 'price' => $amount, 'delete' => '']]);
        $productRepo->save($variant);
        $variants[] = ['id' => (int) $variant->getId(), 'sku' => (string) $variant->getSku(), 'amount' => $amount];
        echo "{$variant->getSku()} saved with {$amount} FPT (US)\n";
    }
} catch (\Magento\Framework\Exception\NoSuchEntityException $e) {
    echo "MH02: " . $e->getMessage() . "\n";
}
echo json_encode(['existed' => $existed, 'parent' => 'MH02', 'variants' => $variants]) . "\n";
