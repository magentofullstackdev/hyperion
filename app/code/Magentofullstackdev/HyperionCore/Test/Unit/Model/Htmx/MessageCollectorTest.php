<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\Model\Htmx;

use Magento\Framework\Escaper;
use Magento\Framework\Message\Collection;
use Magento\Framework\Message\ManagerInterface as MessageManagerInterface;
use Magento\Framework\Message\MessageInterface;
use Magento\Framework\View\Element\Message\InterpretationStrategyInterface;
use Magentofullstackdev\HyperionCore\Model\Htmx\MessageCollector;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The message queue drained into the escaped HTML of a toast.
 */
class MessageCollectorTest extends TestCase
{
    public function testAPlainMessageIsEscapedKeepingTheAllowedInlineTags(): void
    {
        $collector = $this->collector(
            [$this->message(MessageInterface::TYPE_SUCCESS, '', 'You saved <strong>Bag</strong><script>alert(1)</script> & <img src=x onerror=y>')],
            $this->createStub(InterpretationStrategyInterface::class)
        );

        $html = $collector->collect()['html'];

        self::assertStringContainsString('<strong>Bag</strong>', $html);
        self::assertStringNotContainsString('<script', $html);
        self::assertStringNotContainsString('<img', $html);
        self::assertStringContainsString('&amp;', $html);
    }

    public function testAPlainMessageNeverReachesTheInterpretationStrategy(): void
    {
        $strategy = $this->createMock(InterpretationStrategyInterface::class);
        $strategy->expects(self::never())->method('interpret');

        $collector = $this->collector([$this->message(MessageInterface::TYPE_SUCCESS, '', 'Saved.')], $strategy);

        self::assertSame(['html' => 'Saved.', 'has_error' => false], $collector->collect());
    }

    public function testAComplexMessageIsRenderedByItsRenderer(): void
    {
        $strategy = $this->createMock(InterpretationStrategyInterface::class);
        $strategy->expects(self::once())->method('interpret')->willReturn('You added <a href="/cart">Bag</a> to your cart.');

        $collector = $this->collector([$this->message(MessageInterface::TYPE_SUCCESS, 'addCartSuccessMessage', '')], $strategy);

        self::assertSame(
            ['html' => 'You added <a href="/cart">Bag</a> to your cart.', 'has_error' => false],
            $collector->collect()
        );
    }

    public function testARendererFailureIsLoggedAndTheTextEscaped(): void
    {
        $strategy = $this->createStub(InterpretationStrategyInterface::class);
        $strategy->method('interpret')->willThrowException(new \LogicException('no renderer'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('warning')->with(self::stringContains('no renderer'));

        $collector = $this->collector(
            [$this->message(MessageInterface::TYPE_ERROR, 'unknownMessage', '<b>x</b>')],
            $strategy,
            $logger
        );

        self::assertSame(['html' => '&lt;b&gt;x&lt;/b&gt;', 'has_error' => true], $collector->collect());
    }

    /**
     * @return array<string, array{0: string, 1: bool}>
     */
    public static function messageTypes(): array
    {
        return [
            'success' => [MessageInterface::TYPE_SUCCESS, false],
            'error' => [MessageInterface::TYPE_ERROR, true],
            'warning' => [MessageInterface::TYPE_WARNING, true],
            'notice' => [MessageInterface::TYPE_NOTICE, true],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('messageTypes')]
    public function testEveryTypeButSuccessCountsAsAFailure(string $type, bool $hasError): void
    {
        $collector = $this->collector([$this->message($type, '', 'Text')], $this->createStub(InterpretationStrategyInterface::class));

        self::assertSame($hasError, $collector->collect()['has_error']);
    }

    public function testACallerFailureClearsTheQueueAndIsEscaped(): void
    {
        $manager = $this->createMock(MessageManagerInterface::class);
        $manager->expects(self::once())->method('getMessages')->with(true)->willReturn(new Collection());

        $collector = new MessageCollector(
            $manager,
            $this->createStub(InterpretationStrategyInterface::class),
            new Escaper(),
            $this->createStub(LoggerInterface::class)
        );

        self::assertSame(
            ['html' => 'Your session &lt;has&gt; expired', 'has_error' => true],
            $collector->collectFailure('Your session <has> expired')
        );
    }

    /**
     * @param MessageInterface[] $messages
     */
    private function collector(
        array $messages,
        InterpretationStrategyInterface $strategy,
        ?LoggerInterface $logger = null
    ): MessageCollector {
        $collection = new Collection();
        foreach ($messages as $message) {
            $collection->addMessage($message);
        }
        $manager = $this->createStub(MessageManagerInterface::class);
        $manager->method('getMessages')->willReturn($collection);

        return new MessageCollector($manager, $strategy, new Escaper(), $logger ?? $this->createStub(LoggerInterface::class));
    }

    private function message(string $type, string $identifier, string $text): MessageInterface
    {
        $message = $this->createStub(MessageInterface::class);
        $message->method('getType')->willReturn($type);
        $message->method('getIdentifier')->willReturn($identifier);
        $message->method('getText')->willReturn($text);

        return $message;
    }
}
