<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\Model\Http;

use Magento\Framework\App\Http\Context as HttpContext;
use Magento\Framework\Serialize\Serializer\Json;
use Magentofullstackdev\HyperionCore\Model\Http\RememberedToolbar;
use PHPUnit\Framework\TestCase;

/**
 * A remembered toolbar value counts in the vary data of every answer of the
 * request, also when a listing registered it again with its own default.
 * The vary string is a hash of HttpContext::getData(), compared here.
 */
class RememberedToolbarTest extends TestCase
{
    public function testARememberedDefaultSplitsTheVaryOfAListingFromTheOtherAnswersWithoutNormalizing(): void
    {
        $listing = $this->listingContext();
        $menu = $this->menuContext();

        self::assertSame(['current_currency' => 'EUR'], $listing->getData());
        self::assertSame(['current_currency' => 'EUR', 'product_list_limit' => '12'], $menu->getData());
    }

    public function testNormalizedAListingAndTheOtherAnswersHashTheSameData(): void
    {
        $listing = $this->listingContext();
        $remembered = new RememberedToolbar($listing);
        $remembered->record(['product_list_limit' => '12']);

        $remembered->normalize();

        self::assertSame($this->menuContext()->getData(), $listing->getData());
    }

    public function testARememberedValueOtherThanTheDefaultIsAlreadyCountedAndStays(): void
    {
        $listing = $this->context();
        $listing->setValue('product_list_limit', '36', false);
        $listing->setValue('product_list_limit', '36', '12');
        $remembered = new RememberedToolbar($listing);
        $remembered->record(['product_list_limit' => '36']);

        $remembered->normalize();

        self::assertSame(['current_currency' => 'EUR', 'product_list_limit' => '36'], $listing->getData());
    }

    public function testAValueTheContextNoLongerHoldsIsLeftAlone(): void
    {
        $listing = $this->context();
        $listing->setValue('product_list_limit', '24', false);
        $listing->setValue('product_list_limit', '12', '12');
        $remembered = new RememberedToolbar($listing);
        $remembered->record(['product_list_limit' => '24']);

        $remembered->normalize();

        self::assertSame(['current_currency' => 'EUR'], $listing->getData(), 'the answer shows the default');
    }

    public function testNothingRecordedChangesNothing(): void
    {
        $listing = $this->listingContext();
        $remembered = new RememberedToolbar($listing);
        $remembered->record(['product_list_limit' => '', 'product_list_order' => null]);

        $remembered->normalize();

        self::assertSame(['current_currency' => 'EUR'], $listing->getData());
    }

    public function testAValueStoredByTheActionReplacesTheRecordAndEntersTheContext(): void
    {
        $context = $this->context();
        $context->setValue('product_list_limit', '36', false);
        $remembered = new RememberedToolbar($context);
        $remembered->record(['product_list_limit' => '36']);

        $remembered->recordStored(['product_list_limit' => '12', 'product_list_order' => null]);
        $context->setValue('product_list_limit', '12', '12');
        $remembered->normalize();

        self::assertSame(['current_currency' => 'EUR', 'product_list_limit' => '12'], $context->getData());
    }

    public function testAnEmptiedSessionKeepsTheRecordedValues(): void
    {
        $listing = $this->listingContext();
        $remembered = new RememberedToolbar($listing);
        $remembered->record(['product_list_limit' => '12']);

        $remembered->recordStored(['product_list_limit' => null, 'product_list_order' => '']);
        $remembered->normalize();

        self::assertSame($this->menuContext()->getData(), $listing->getData());
    }

    public function testAnUnchangedStoredValueLeavesTheContextAsTheAnswerSetIt(): void
    {
        $context = $this->context();
        $context->setValue('product_list_limit', '24', false);
        $remembered = new RememberedToolbar($context);
        $remembered->record(['product_list_limit' => '24']);
        $context->setValue('product_list_limit', '12', '12');

        $remembered->recordStored(['product_list_limit' => '24']);
        $remembered->normalize();

        self::assertSame(['current_currency' => 'EUR'], $context->getData(), 'the answer shows the default');
    }

    public function testTheNextRequestStartsWithNothingRecorded(): void
    {
        $listing = $this->listingContext();
        $remembered = new RememberedToolbar($listing);
        $remembered->record(['product_list_limit' => '12']);

        $remembered->_resetState();
        $remembered->normalize();

        self::assertSame(['current_currency' => 'EUR'], $listing->getData());
    }

    /**
     * A listing answer: the context plugin registered the remembered 12 with
     * the default `false`, then the toolbar block registered it with the
     * listing's default 12.
     */
    private function listingContext(): HttpContext
    {
        $context = $this->context();
        $context->setValue('product_list_limit', '12', false);
        $context->setValue('product_list_limit', '12', '12');

        return $context;
    }

    /**
     * Any other answer of the same visitor: only the context plugin ran.
     */
    private function menuContext(): HttpContext
    {
        $context = $this->context();
        $context->setValue('product_list_limit', '12', false);

        return $context;
    }

    private function context(): HttpContext
    {
        $context = new HttpContext([], [], $this->createStub(Json::class));
        $context->setValue('current_currency', 'EUR', 'USD');

        return $context;
    }
}
