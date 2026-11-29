<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
// Fixture for the sparse swatch matrix checks of e2e/pw-catalog-completeness.mjs. Runs inside php-fpm as www-data:
//   php /tmp/sparse-configurable-fixture.php /var/www/html           creates the configurable "Hyperion Sparse
//                                                                     Matrix Tee" (SKU HYP-SPARSE, URL key
//                                                                     hyperion-sparse-matrix-tee, default website)
//                                                                     on the attribute set of the sample hoodie MH01,
//                                                                     with five children over the sample `color` and
//                                                                     `size` swatches: Red S, Red M, Blue M, Blue L,
//                                                                     Green L (every color and size has a product,
//                                                                     most pairs have none). A product left by an
//                                                                     earlier run is deleted first, so the state is
//                                                                     always the same.
//   php /tmp/sparse-configurable-fixture.php /var/www/html --remove  deletes the parent and the children (silent
//                                                                     when they do not exist)
// Prints a JSON summary the check reads (attribute ids, option ids, child prices). Reindex and flush afterwards.
declare(strict_types=1);
$root = $argv[1] ?? '/var/www/html';
$remove = in_array('--remove', array_slice($argv, 2), true);

const PARENT_SKU = 'HYP-SPARSE';
const MATRIX = [
    ['Red', 'S', 31.0],
    ['Red', 'M', 32.0],
    ['Blue', 'M', 33.0],
    ['Blue', 'L', 34.0],
    ['Green', 'L', 35.0],
];

require $root . '/app/bootstrap.php';
$bootstrap = \Magento\Framework\App\Bootstrap::create($root, $_SERVER);
$om = $bootstrap->getObjectManager();
$om->get(\Magento\Framework\App\State::class)->setAreaCode('adminhtml');
$om->get(\Magento\Framework\Registry::class)->register('isSecureArea', true);
$productRepo = $om->get(\Magento\Catalog\Api\ProductRepositoryInterface::class);

$childSku = static fn (string $color, string $size): string => PARENT_SKU . '-' . strtoupper($color) . '-' . $size;
$deleteAll = static function () use ($productRepo, $childSku): int {
    $deleted = 0;
    $skus = [PARENT_SKU];
    foreach (MATRIX as [$color, $size]) {
        $skus[] = $childSku($color, $size);
    }
    foreach ($skus as $sku) {
        try {
            $productRepo->deleteById($sku);
            $deleted++;
        } catch (\Magento\Framework\Exception\NoSuchEntityException $e) {
            // not there: nothing to delete
        }
    }
    return $deleted;
};

if ($remove) {
    echo json_encode(['removed' => $deleteAll()]) . "\n";
    exit(0);
}
$deleteAll();

$attributeRepo = $om->get(\Magento\Catalog\Api\ProductAttributeRepositoryInterface::class);
$attributes = [];
foreach (['color', 'size'] as $code) {
    try {
        $attributes[$code] = $attributeRepo->get($code);
    } catch (\Magento\Framework\Exception\NoSuchEntityException $e) {
        echo json_encode(['error' => "attribute $code does not exist (sample data expected)"]) . "\n";
        exit(1);
    }
}
$optionIds = [];
foreach (MATRIX as [$color, $size]) {
    foreach (['color' => $color, 'size' => $size] as $code => $label) {
        $id = $attributes[$code]->getSource()->getOptionId($label);
        if ($id === null || $id === '' || $id === false) {
            echo json_encode(['error' => "option $label of $code does not exist (sample data expected)"]) . "\n";
            exit(1);
        }
        $optionIds[$code][$label] = (string) $id;
    }
}

try {
    $setId = (int) $productRepo->get('MH01')->getAttributeSetId();
} catch (\Magento\Framework\Exception\NoSuchEntityException $e) {
    echo json_encode(['error' => 'the sample configurable MH01 does not exist (its attribute set carries color and size)']) . "\n";
    exit(1);
}
$websiteId = (int) $om->get(\Magento\Store\Model\StoreManagerInterface::class)->getDefaultStoreView()->getWebsiteId();

$base = static function (string $type, string $sku, string $name) use ($om, $setId, $websiteId): \Magento\Catalog\Model\Product {
    /** @var \Magento\Catalog\Model\Product $product */
    $product = $om->create(\Magento\Catalog\Model\Product::class);
    $product->setStoreId(0)
        ->setTypeId($type)
        ->setAttributeSetId($setId)
        ->setSku($sku)
        ->setName($name)
        ->setStatus(\Magento\Catalog\Model\Product\Attribute\Source\Status::STATUS_ENABLED)
        ->setTaxClassId(0)
        ->setWebsiteIds([$websiteId]);
    return $product;
};

$children = [];
foreach (MATRIX as [$color, $size, $price]) {
    $sku = $childSku($color, $size);
    $child = $base(\Magento\Catalog\Model\Product\Type::TYPE_SIMPLE, $sku, "Hyperion Sparse Matrix Tee-$size-$color")
        ->setUrlKey('hyperion-sparse-matrix-tee-' . strtolower($color . '-' . $size))
        ->setVisibility(\Magento\Catalog\Model\Product\Visibility::VISIBILITY_NOT_VISIBLE)
        ->setPrice($price)
        ->setWeight(1.0)
        ->setData('color', $optionIds['color'][$color])
        ->setData('size', $optionIds['size'][$size])
        ->setStockData(['use_config_manage_stock' => 1, 'qty' => 100, 'is_in_stock' => 1]);
    $saved = $productRepo->save($child);
    $children[] = ['id' => (int) $saved->getId(), 'sku' => $sku, 'color' => $color, 'size' => $size, 'price' => $price];
}

$values = [];
foreach (['color', 'size'] as $code) {
    foreach (array_unique(array_column(MATRIX, $code === 'color' ? 0 : 1)) as $label) {
        $values[$code][] = [
            'label' => $label,
            'attribute_id' => (string) $attributes[$code]->getAttributeId(),
            'value_index' => $optionIds[$code][$label],
        ];
    }
}
$configurableOptions = $om->get(\Magento\ConfigurableProduct\Helper\Product\Options\Factory::class)->create([
    [
        'attribute_id' => (string) $attributes['color']->getAttributeId(),
        'code' => 'color',
        'label' => 'Color',
        'position' => '0',
        'values' => $values['color'],
    ],
    [
        'attribute_id' => (string) $attributes['size']->getAttributeId(),
        'code' => 'size',
        'label' => 'Size',
        'position' => '1',
        'values' => $values['size'],
    ],
]);
$parent = $base(\Magento\ConfigurableProduct\Model\Product\Type\Configurable::TYPE_CODE, PARENT_SKU, 'Hyperion Sparse Matrix Tee')
    ->setUrlKey('hyperion-sparse-matrix-tee')
    ->setVisibility(\Magento\Catalog\Model\Product\Visibility::VISIBILITY_BOTH)
    ->setStockData(['use_config_manage_stock' => 1, 'is_in_stock' => 1]);
$extension = $parent->getExtensionAttributes();
$extension->setConfigurableProductOptions($configurableOptions);
$extension->setConfigurableProductLinks(array_column($children, 'id'));
$parent->setExtensionAttributes($extension);
$savedParent = $productRepo->save($parent);

echo json_encode([
    'id' => (int) $savedParent->getId(),
    'sku' => PARENT_SKU,
    'url_key' => 'hyperion-sparse-matrix-tee',
    'attributes' => [
        'color' => (string) $attributes['color']->getAttributeId(),
        'size' => (string) $attributes['size']->getAttributeId(),
    ],
    'options' => $optionIds,
    'children' => $children,
]) . "\n";
