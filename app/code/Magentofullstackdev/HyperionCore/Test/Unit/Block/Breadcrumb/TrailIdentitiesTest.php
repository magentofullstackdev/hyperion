<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\Block\Breadcrumb;

use Magento\Framework\View\Element\Context;
use Magentofullstackdev\HyperionCore\Block\Breadcrumb\TrailIdentities;
use Magentofullstackdev\HyperionCore\Model\Breadcrumb\TrailCategories;
use PHPUnit\Framework\TestCase;

/**
 * The output-less block that tags the page with the categories of its breadcrumb trail.
 *
 * @covers \Magentofullstackdev\HyperionCore\Block\Breadcrumb\TrailIdentities
 */
class TrailIdentitiesTest extends TestCase
{
    public function testATrailOfTwoCategoriesGivesTheirTwoTags(): void
    {
        $trail = new TrailCategories();
        $trail->set([3, 4]);

        self::assertSame(['cat_c_3', 'cat_c_4'], $this->block($trail)->getIdentities());
    }

    public function testNoTrailGivesNoTag(): void
    {
        self::assertSame([], $this->block(new TrailCategories())->getIdentities());
    }

    public function testTheBlockHasNoMarkupAndNoBlockCache(): void
    {
        $trail = new TrailCategories();
        $trail->set([3]);
        $block = $this->block($trail);

        $render = new \ReflectionMethod($block, '_toHtml');
        self::assertSame('', $render->invoke($block));
        self::assertNull($block->getData('cache_lifetime'));
    }

    private function block(TrailCategories $trail): TrailIdentities
    {
        $arguments = [];
        foreach ((new \ReflectionClass(Context::class))->getConstructor()?->getParameters() ?? [] as $parameter) {
            $type = $parameter->getType();
            if ($type instanceof \ReflectionNamedType && !$type->isBuiltin()) {
                /** @var class-string $class */
                $class = $type->getName();
                $arguments[$parameter->getName()] = $this->createStub($class);
            } elseif ($parameter->isDefaultValueAvailable()) {
                $arguments[$parameter->getName()] = $parameter->getDefaultValue();
            } else {
                self::fail(sprintf('No stub for the context argument $%s.', $parameter->getName()));
            }
        }

        return new TrailIdentities(new Context(...$arguments), $trail);
    }
}
