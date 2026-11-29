<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\Block;

use Magento\Catalog\Model\ResourceModel\Category\CollectionFactory as CategoryCollectionFactory;
use Magento\Cms\Api\Data\BlockInterface as CmsBlockInterface;
use Magento\Cms\Api\GetBlockByIdentifierInterface;
use Magento\Framework\Exception\NoSuchEntityException;
use Magento\Framework\View\Element\AbstractBlock;
use Magento\Framework\View\Element\Template\Context;
use Magento\Framework\View\LayoutInterface;
use Magento\Store\Api\Data\StoreInterface;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCore\Block\Hero;
use PHPUnit\Framework\TestCase;

/**
 * The home page hero: the CMS block of the current store, its cache tags
 * whether it exists or not, one lookup per block.
 *
 * @covers \Magentofullstackdev\HyperionCore\Block\Hero
 */
class HeroTest extends TestCase
{
    private const STORE_ID = 3;

    public function testTheHeroOfTheCurrentStoreIsRenderedAndLookedUpOnce(): void
    {
        $lookup = $this->createMock(GetBlockByIdentifierInterface::class);
        $lookup->expects(self::once())
            ->method('execute')
            ->with('hyperion_hero', self::STORE_ID)
            ->willReturn($this->cmsBlock(7, true));
        $hero = $this->hero($lookup);

        self::assertSame('<p>Hero</p>', $hero->getHeroContent());
        self::assertSame(['cms_b_hyperion_hero', 'cms_b_7'], $hero->getIdentities());
    }

    public function testAMissingHeroShowsThePlaceholderAndKeepsTheIdentifierTag(): void
    {
        $lookup = $this->createMock(GetBlockByIdentifierInterface::class);
        $lookup->expects(self::once())
            ->method('execute')
            ->willThrowException(new NoSuchEntityException(__('No such block.')));
        $hero = $this->hero($lookup);

        self::assertNull($hero->getHeroContent());
        self::assertSame(['cms_b_hyperion_hero'], $hero->getIdentities());
    }

    public function testADisabledHeroIsNotRenderedButCarriesBothTags(): void
    {
        $lookup = $this->createStub(GetBlockByIdentifierInterface::class);
        $lookup->method('execute')->willReturn($this->cmsBlock(9, false));
        $hero = $this->hero($lookup);

        self::assertNull($hero->getHeroContent());
        self::assertSame(['cms_b_hyperion_hero', 'cms_b_9'], $hero->getIdentities());
    }

    private function cmsBlock(int $id, bool $active): CmsBlockInterface
    {
        $block = $this->createStub(CmsBlockInterface::class);
        $block->method('getId')->willReturn($id);
        $block->method('isActive')->willReturn($active);

        return $block;
    }

    private function hero(GetBlockByIdentifierInterface $lookup): Hero
    {
        $hero = new Hero(
            $this->templateContext(),
            $lookup,
            $this->createStub(CategoryCollectionFactory::class)
        );

        $renderer = $this->createStub(AbstractBlock::class);
        $renderer->method('toHtml')->willReturn('<p>Hero</p>');
        $layout = $this->createStub(LayoutInterface::class);
        $layout->method('createBlock')->willReturn($renderer);
        $hero->setLayout($layout);

        return $hero;
    }

    /**
     * The block context with a stub for every constructor argument.
     */
    private function templateContext(): Context
    {
        $store = $this->createStub(StoreInterface::class);
        $store->method('getId')->willReturn(self::STORE_ID);
        $storeManager = $this->createStub(StoreManagerInterface::class);
        $storeManager->method('getStore')->willReturn($store);

        $arguments = [];
        foreach ((new \ReflectionClass(Context::class))->getConstructor()?->getParameters() ?? [] as $parameter) {
            $type = $parameter->getType();
            if ($parameter->getName() === 'storeManager') {
                $arguments['storeManager'] = $storeManager;
            } elseif ($type instanceof \ReflectionNamedType && !$type->isBuiltin()) {
                /** @var class-string $class */
                $class = $type->getName();
                $arguments[$parameter->getName()] = $this->createStub($class);
            } elseif ($parameter->isDefaultValueAvailable()) {
                $arguments[$parameter->getName()] = $parameter->getDefaultValue();
            } else {
                self::fail(sprintf('No stub for the context argument $%s.', $parameter->getName()));
            }
        }

        return new Context(...$arguments);
    }
}
