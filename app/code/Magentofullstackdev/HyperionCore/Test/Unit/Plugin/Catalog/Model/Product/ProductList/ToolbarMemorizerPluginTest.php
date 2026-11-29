<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\Plugin\Catalog\Model\Product\ProductList;

use Magento\Catalog\Model\Product\ProductList\ToolbarMemorizer;
use Magento\Catalog\Model\Session as CatalogSession;
use Magento\Framework\App\Action\AbstractAction;
use Magento\Framework\App\Http\Context as HttpContext;
use Magento\Framework\Serialize\Serializer\Json;
use Magentofullstackdev\HyperionCore\Model\Http\RememberedToolbar;
use Magentofullstackdev\HyperionCore\Plugin\Catalog\Model\Product\ProductList\ToolbarMemorizerPlugin;
use Magentofullstackdev\HyperionCore\Plugin\Framework\App\Action\CatalogContextPlugin;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The toolbar values core's category action memorizes enter the vary string
 * of its answer (the toolbar redirect) the way they enter every answer that
 * follows, although the same action empties the catalog session before it
 * returns.
 */
class ToolbarMemorizerPluginTest extends TestCase
{
    /** @var array<string, string> catalog session storage kept between the requests of one visitor */
    private array $storedSession = [];

    public function testTheValuesTheSessionHoldsAfterTheMemorizationAreRecorded(): void
    {
        $session = $this->session(['product_list_limit' => '12', 'product_list_order' => 'name']);
        $remembered = $this->createMock(RememberedToolbar::class);
        $remembered->expects(self::once())->method('recordStored')->with([
            'product_list_order' => 'name',
            'product_list_dir' => null,
            'product_list_mode' => null,
            'product_list_limit' => '12',
        ]);

        $plugin = new ToolbarMemorizerPlugin($session, $remembered, $this->createStub(LoggerInterface::class));

        self::assertNull($plugin->afterMemorizeParams($this->memorizer(true), null));
    }

    public function testNothingIsReadWhileTheStoreDoesNotRememberPagination(): void
    {
        $session = $this->createMock(CatalogSession::class);
        $session->expects(self::never())->method('getData');
        $remembered = $this->createMock(RememberedToolbar::class);
        $remembered->expects(self::never())->method('recordStored');

        $plugin = new ToolbarMemorizerPlugin($session, $remembered, $this->createStub(LoggerInterface::class));

        self::assertNull($plugin->afterMemorizeParams($this->memorizer(false), null));
    }

    public function testAFailureIsLoggedAndTheMemorizerResultReturned(): void
    {
        $session = $this->createStub(CatalogSession::class);
        $session->method('getData')->willThrowException(new \RuntimeException('session storage down'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::stringContains('session storage down'));

        $plugin = new ToolbarMemorizerPlugin($session, $this->createStub(RememberedToolbar::class), $logger);

        self::assertNull($plugin->afterMemorizeParams($this->memorizer(true), null));
    }

    /**
     * A remembered 36, then `?product_list_limit=12` (the listing default):
     * the redirect, the next listing and a product page hash the same data.
     *
     * @param array<string, array{0: mixed, 1: mixed}> $visitor
     */
    #[DataProvider('visitors')]
    public function testTheRedirectToTheDefaultPageSizeHashesTheDataOfTheAnswersThatFollow(array $visitor): void
    {
        $this->storedSession = ['product_list_limit' => '36'];

        $redirect = $this->answer($visitor, ['product_list_limit' => '12'], true);
        $listing = $this->answer($visitor, [], true);
        $productPage = $this->answer($visitor, [], false);

        self::assertSame('12', $listing['product_list_limit'] ?? null);
        self::assertSame($listing, $redirect);
        self::assertSame($listing, $productPage);
        self::assertSame($listing, $this->answer($visitor, [], true), 'the next listing stays in the bucket');
    }

    /**
     * A first visit that asks the default page size: the redirect and every
     * answer after it agree on one value.
     *
     * @param array<string, array{0: mixed, 1: mixed}> $visitor
     */
    #[DataProvider('visitors')]
    public function testAFirstRequestForTheDefaultPageSizeHashesTheDataOfTheAnswersThatFollow(array $visitor): void
    {
        $this->storedSession = [];

        $redirect = $this->answer($visitor, ['product_list_limit' => '12'], true);

        self::assertSame($this->answer($visitor, [], true), $redirect);
        self::assertSame($this->answer($visitor, [], false), $redirect);
    }

    /**
     * Core's category action builds the page layout before it returns, and
     * the depersonalization empties the catalog session then: without the
     * record taken at the memorization, the redirect hashes the data without
     * the new limit and the listing it leads to hashes it with the limit.
     */
    public function testWithoutTheRecordAtTheMemorizationTheRedirectAndTheListingHashDifferentData(): void
    {
        $guest = self::visitors()['guest'][0];
        $this->storedSession = ['product_list_limit' => '36'];

        $redirect = $this->answer($guest, ['product_list_limit' => '12'], true, false);
        $listing = $this->answer($guest, [], true, false);

        self::assertSame([], $redirect);
        self::assertSame(['product_list_limit' => '12'], $listing);
    }

    public function testTheRedirectHashesTheListingDataAlsoWhenTheToolbarDoesNotRender(): void
    {
        $guest = self::visitors()['guest'][0];
        $this->storedSession = ['product_list_limit' => '36'];

        $redirect = $this->answer($guest, ['product_list_limit' => '12'], true, true, false);

        self::assertSame(['product_list_limit' => '12'], $redirect);
    }

    public function testAChangeToAnotherValueThanTheDefaultHashesTheDataOfTheAnswersThatFollow(): void
    {
        $guest = self::visitors()['guest'][0];
        $this->storedSession = ['product_list_limit' => '12'];

        $redirect = $this->answer($guest, ['product_list_limit' => '36'], true);

        self::assertSame(['product_list_limit' => '36'], $redirect);
        self::assertSame($redirect, $this->answer($guest, [], true));
        self::assertSame($redirect, $this->answer($guest, [], false));
    }

    /**
     * HTTP context values of the visitor before any toolbar value: value and default.
     *
     * @return array<string, array{0: array<string, array{0: mixed, 1: mixed}>}>
     */
    public static function visitors(): array
    {
        return [
            'guest' => [[
                'current_currency' => ['EUR', 'EUR'],
                'customer_logged_in' => [false, false],
            ]],
            'customer' => [[
                'current_currency' => ['EUR', 'EUR'],
                'customer_group' => ['1', 0],
                'customer_logged_in' => [true, false],
            ]],
        ];
    }

    /**
     * One request of the visitor on real context objects, in the order Magento
     * runs it: core's catalog context plugin, CatalogContextPlugin, the action
     * (the memorizer, then the layout build that empties the session), the
     * toolbar block while the page renders, the normalization at send time.
     *
     * @param array<string, array{0: mixed, 1: mixed}> $visitor
     * @param array<string, string> $request toolbar parameters of the request
     * @param bool $categoryAction core's category action (memorizes, renders the toolbar)
     * @param bool $recordAtMemorization whether the plugin under test is installed
     * @param bool $toolbarRenders whether the toolbar block runs (no block cache hit)
     * @return array<string, mixed> the data the vary string hashes
     */
    private function answer(
        array $visitor,
        array $request,
        bool $categoryAction,
        bool $recordAtMemorization = true,
        bool $toolbarRenders = true
    ): array {
        $data = $this->storedSession;
        $session = $this->createStub(CatalogSession::class);
        $session->method('getData')->willReturnCallback(
            static function (string $key = '') use (&$data) {
                return $data[$key] ?? null;
            }
        );
        $context = new HttpContext([], [], $this->createStub(Json::class));
        foreach ($visitor as $name => [$value, $default]) {
            $context->setValue($name, $value, $default);
        }
        $remembered = new RememberedToolbar($context);
        $memorizer = $this->memorizer(true);
        $logger = $this->createStub(LoggerInterface::class);
        $contextPlugin = new CatalogContextPlugin($memorizer, $session, $context, $logger, $remembered);

        // Magento\Catalog\Plugin\Framework\App\Action\ContextPlugin::beforeDispatch()
        foreach ($data as $name => $value) {
            $context->setValue($name, $value, false);
        }
        $contextPlugin->beforeExecute($this->createStub(AbstractAction::class));

        $limit = null;
        if ($categoryAction) {
            // ToolbarMemorizer::memorizeParams(): stores every request value, and
            // the session write at the end of the request keeps it
            foreach ($request as $name => $value) {
                $data[$name] = $value;
                $this->storedSession[$name] = $value;
            }
            if ($recordAtMemorization) {
                (new ToolbarMemorizerPlugin($session, $remembered, $logger))->afterMemorizeParams($memorizer, null);
            }
            $limit = $data['product_list_limit'] ?? '12';
        }
        // the layout build inside the action: the depersonalization empties the catalog session
        $data = [];
        if ($categoryAction && $toolbarRenders) {
            // Magento\Catalog\Block\Product\ProductList\Toolbar::getLimit() with the listing default
            $context->setValue('product_list_limit', $limit, '12');
        }
        $remembered->normalize();

        return $context->getData();
    }

    private function memorizer(bool $allowed): ToolbarMemorizer
    {
        $memorizer = $this->createStub(ToolbarMemorizer::class);
        $memorizer->method('isMemorizingAllowed')->willReturn($allowed);

        return $memorizer;
    }

    /**
     * @param array<string, string> $data
     */
    private function session(array $data): CatalogSession
    {
        $session = $this->createStub(CatalogSession::class);
        $session->method('getData')->willReturnCallback(static fn (string $key = '') => $data[$key] ?? null);

        return $session;
    }
}
