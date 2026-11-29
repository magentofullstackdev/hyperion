<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSampleData\Setup\Patch\Data;

use Magento\Cms\Api\BlockRepositoryInterface;
use Magento\Cms\Model\BlockFactory;
use Magento\Cms\Model\ResourceModel\Block\CollectionFactory as BlockCollectionFactory;
use Magento\Framework\Setup\Patch\DataPatchInterface;
use Magento\Store\Model\Store;
use Psr\Log\LoggerInterface;

/**
 * Creates the two CMS blocks the product page reads, with sample content:
 *
 *  - `hyperion_pdp_buybox`, printed under the Add to Cart button (returns,
 *    payment and secure checkout lines);
 *  - `hyperion_size_guide`, the size guide dialog of products with options
 *    (a size table and how to measure), served by `hyperion/block/sizeguide`
 *    while `hyperion/catalog/size_guide_block` names it.
 *
 * Every text is a `trans` directive, so each store view shows the
 * translation this module ships in `i18n/`. A block whose identifier already
 * exists in any store view is left as it is, and the patch runs once: a block
 * edited, disabled or deleted later is never written again.
 */
class CreateProductPageBlocks implements DataPatchInterface
{
    public const BUYBOX = 'hyperion_pdp_buybox';
    public const SIZE_GUIDE = 'hyperion_size_guide';

    public function __construct(
        private readonly BlockCollectionFactory $blockCollectionFactory,
        private readonly BlockFactory $blockFactory,
        private readonly BlockRepositoryInterface $blockRepository,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * @inheritDoc
     */
    public function apply(): self
    {
        $this->create(self::BUYBOX, 'Product page: under Add to Cart', $this->buyBoxContent());
        $this->create(self::SIZE_GUIDE, 'Product page: size guide', $this->sizeGuideContent());

        return $this;
    }

    /**
     * Creates the block for every store view unless a block with the identifier exists.
     *
     * @param string $identifier
     * @param string $title
     * @param string $content
     * @return void
     */
    private function create(string $identifier, string $title, string $content): void
    {
        try {
            $existing = $this->blockCollectionFactory->create()
                ->addFieldToFilter('identifier', $identifier);
            if ($existing->getSize() > 0) {
                return;
            }

            $block = $this->blockFactory->create();
            $block->setData([
                'identifier' => $identifier,
                'title' => $title,
                'content' => $content,
                'is_active' => 1,
                'stores' => [Store::DEFAULT_STORE_ID],
            ]);
            $this->blockRepository->save($block);
        } catch (\Throwable $e) {
            $this->logger->error(
                'HyperionSampleData: the CMS block ' . $identifier . ' was not created: ' . $e->getMessage()
            );
        }
    }

    /**
     * Three short lines. The utilities are the ones the product page templates already use, so the theme's
     * product page stylesheets carry them.
     *
     * @return string
     */
    private function buyBoxContent(): string
    {
        return implode("\n", [
            '<ul class="mt-4 space-y-1 text-sm text-muted">',
            '<li>{{trans "Free returns within 30 days of delivery."}}</li>',
            '<li>{{trans "Pay by card, digital wallet or bank transfer."}}</li>',
            '<li>{{trans "Secure checkout: your payment details are encrypted."}}</li>',
            '</ul>',
        ]);
    }

    /**
     * Plain semantic HTML for the dialog body (its heading is printed by the dialog): an introduction, a table
     * with a caption and row and column headers, and a list on how to measure. The dialog's prose styles lay it out.
     *
     * @return string
     */
    private function sizeGuideContent(): string
    {
        $rows = [
            ['XS', '80-84', '62-66', '86-90'],
            ['S', '85-90', '67-72', '91-96'],
            ['M', '91-96', '73-78', '97-102'],
            ['L', '97-102', '79-84', '103-108'],
            ['XL', '103-108', '85-90', '109-114'],
            ['XXL', '109-114', '91-96', '115-120'],
        ];
        $body = [];
        foreach ($rows as [$size, $chest, $waist, $hips]) {
            $body[] = '<tr><th scope="row">' . $size . '</th><td>' . $chest . '</td><td>' . $waist . '</td><td>'
                . $hips . '</td></tr>';
        }

        return implode("\n", array_merge(
            [
                '<p>{{trans "Find your size by comparing your body measurements with the table below.'
                    . ' Between two sizes, choose the larger one for a relaxed fit."}}</p>',
                '<table>',
                '<caption>{{trans "Body measurements in centimeters"}}</caption>',
                '<thead><tr><th scope="col">{{trans "Garment size"}}</th><th scope="col">{{trans "Chest"}}</th>'
                    . '<th scope="col">{{trans "Waist"}}</th><th scope="col">{{trans "Hips"}}</th></tr></thead>',
                '<tbody>',
            ],
            $body,
            [
                '</tbody>',
                '</table>',
                '<h3>{{trans "How to measure"}}</h3>',
                '<ul>',
                '<li>{{trans "Chest: around the fullest part, under the arms, keeping the tape level."}}</li>',
                '<li>{{trans "Waist: around the narrowest part of the waist."}}</li>',
                '<li>{{trans "Hips: around the fullest part, with your feet together."}}</li>',
                '</ul>',
            ]
        ));
    }

    /**
     * @inheritDoc
     */
    public static function getDependencies(): array
    {
        return [];
    }

    /**
     * @inheritDoc
     */
    public function getAliases(): array
    {
        return [];
    }
}
