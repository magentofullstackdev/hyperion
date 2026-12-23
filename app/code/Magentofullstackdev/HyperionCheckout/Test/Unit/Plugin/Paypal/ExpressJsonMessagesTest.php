<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Test\Unit\Plugin\Paypal;

use Magento\Framework\Controller\Result\Json;
use Magento\Framework\Controller\Result\Raw;
use Magento\Framework\Message\Collection;
use Magento\Framework\Message\Error;
use Magento\Framework\Message\ManagerInterface;
use Magento\Framework\Message\MessageInterface;
use Magento\Framework\Message\Success;
use Magentofullstackdev\HyperionCheckout\Plugin\Paypal\ExpressJsonMessages;
use Magentofullstackdev\HyperionCore\Model\Design\ThemeScope;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * A PayPal Express JSON action that fails reports the reason in its body; the
 * copy it adds to the session messages must not wait for the next page.
 *
 * The message manager of the test keeps a real collection, cleared the way
 * the framework's manager clears it (a clone is returned).
 *
 * @covers \Magentofullstackdev\HyperionCheckout\Plugin\Paypal\ExpressJsonMessages
 */
class ExpressJsonMessagesTest extends TestCase
{
    private const FRONTEND_DI = __DIR__ . '/../../../../etc/frontend/di.xml';

    private Collection $queue;

    /** How often the plugin read the queue. */
    private int $reads = 0;

    protected function setUp(): void
    {
        $this->queue = new Collection();
        $this->reads = 0;
    }

    public function testAMessageTheActionQueuedIsTakenBackAndTheAnswerIsUntouched(): void
    {
        $answer = $this->createStub(Json::class);
        $result = $this->plugin(true)->aroundExecute(new \stdClass(), function () use ($answer) {
            $this->queue->addMessage(new Error('PayPal gateway has rejected request.'));

            return $answer;
        });

        self::assertSame($answer, $result);
        self::assertSame([], $this->queue->getItems());
    }

    public function testAMessageQueuedBeforeTheActionStays(): void
    {
        $earlier = new Success('You added the product to your cart.');
        $this->queue->addMessage($earlier);

        $this->plugin(true)->aroundExecute(new \stdClass(), function (): Json {
            $this->queue->addMessage(new Error('We can\'t initialize Express Checkout.'));

            return $this->createStub(Json::class);
        });

        self::assertSame([$earlier], $this->queue->getItems());
    }

    public function testTheReasonOfAGuardThatAnswersWithARedirectStaysQueued(): void
    {
        // Catalog mode and the rate limiter answer in place of the action and queue their reason for the next page.
        $redirect = $this->createStub(Raw::class);
        $result = $this->plugin(true)->aroundExecute(new \stdClass(), function () use ($redirect): Raw {
            $this->queue->addMessage(new Error('Please sign in to continue.'));

            return $redirect;
        });

        self::assertSame($redirect, $result);
        self::assertCount(1, $this->queue->getItems());
    }

    public function testAFailureOfTheMessageQueueIsLoggedAndTheAnswerGoesOut(): void
    {
        $answer = $this->createStub(Json::class);
        $manager = $this->createStub(ManagerInterface::class);
        $manager->method('getMessages')->willReturnCallback(function (bool $clear = false): Collection {
            if ($clear) {
                throw new \RuntimeException('session storage is gone');
            }

            return $this->queue;
        });
        $themeScope = $this->createStub(ThemeScope::class);
        $themeScope->method('isHyperionActive')->willReturn(true);
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::stringContains('session storage is gone'));

        $result = (new ExpressJsonMessages($manager, $themeScope, $logger))
            ->aroundExecute(new \stdClass(), static fn () => $answer);

        self::assertSame($answer, $result);
    }

    public function testASuccessfulActionChangesNothing(): void
    {
        $earlier = new Success('Saved.');
        $this->queue->addMessage($earlier);

        $this->plugin(true)->aroundExecute(new \stdClass(), fn () => $this->createStub(Json::class));

        self::assertSame([$earlier], $this->queue->getItems());
    }

    public function testOnAnotherThemeTheQueueIsLeftToThatTheme(): void
    {
        $this->plugin(false)->aroundExecute(new \stdClass(), function (): Json {
            $this->queue->addMessage(new Error('PayPal gateway has rejected request.'));

            return $this->createStub(Json::class);
        });

        self::assertCount(1, $this->queue->getItems());
        self::assertSame(0, $this->reads);
    }

    #[DataProvider('jsonActions')]
    public function testThePluginIsDeclaredOnTheJsonAction(string $action): void
    {
        $xml = simplexml_load_string((string) file_get_contents(self::FRONTEND_DI));
        self::assertNotFalse($xml);
        $plugins = $xml->xpath(sprintf('//type[@name="Magento\\Paypal\\Controller\\Express\\%s"]/plugin', $action)) ?: [];
        $types = array_map(static fn ($plugin): string => (string) $plugin['type'], $plugins);

        self::assertContains(ExpressJsonMessages::class, $types);
    }

    /**
     * @return array<string, array{string}>
     */
    public static function jsonActions(): array
    {
        return ['the token request' => ['GetTokenData'], 'the authorization' => ['OnAuthorization']];
    }

    private function plugin(bool $hyperionTheme): ExpressJsonMessages
    {
        $themeScope = $this->createStub(ThemeScope::class);
        $themeScope->method('isHyperionActive')->willReturn($hyperionTheme);

        $manager = $this->createStub(ManagerInterface::class);
        $manager->method('getMessages')->willReturnCallback(function (bool $clear = false): Collection {
            $this->reads++;
            if (!$clear) {
                return $this->queue;
            }
            $copy = clone $this->queue;
            $this->queue->clear();

            return $copy;
        });
        $manager->method('addMessage')->willReturnCallback(function (MessageInterface $message) use ($manager) {
            $this->queue->addMessage($message);

            return $manager;
        });

        return new ExpressJsonMessages($manager, $themeScope, $this->createStub(LoggerInterface::class));
    }
}
