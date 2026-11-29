<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\Plugin\Framework\App\Response;

use Magento\Framework\App\Http\Context as HttpContext;
use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\App\Response\Http as HttpResponse;
use Magento\Framework\Session\Config\ConfigInterface as SessionConfig;
use Magento\Framework\Stdlib\Cookie\CookieMetadataFactory;
use Magento\Framework\Stdlib\Cookie\SensitiveCookieMetadata;
use Magento\Framework\Stdlib\CookieManagerInterface;
use Magento\Framework\Url\HostChecker;
use Magentofullstackdev\HyperionCore\Model\Htmx\RequestContext;
use Magentofullstackdev\HyperionCore\Plugin\Framework\App\Response\SendVaryGuardPlugin;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * Page answers and answers that changed the vary context send core's vary
 * cookie; a private fragment answer renews the cookie the request carried
 * only while it is still the vary of the session, lets core delete it when
 * the session has the default context, and never writes a value of its own.
 */
class SendVaryGuardPluginTest extends TestCase
{
    private const PAGE_VARY = 'aa11bb22cc33dd44ee55ff6677889900aa11bb22cc33dd44ee55ff6677889900';
    private const FRAGMENT_VARY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

    private RequestContext $requestContext;

    private ?string $requestCookie = null;

    private ?string $computedVary = null;

    private int $proceeded = 0;

    /** @var array<int, array{0: string, 1: string, 2: SensitiveCookieMetadata|null}> vary cookies written */
    private array $written = [];

    protected function setUp(): void
    {
        $this->requestContext = new RequestContext(
            $this->createStub(HttpRequest::class),
            $this->createStub(HostChecker::class)
        );
    }

    public function testAPageResponseRunsCoreOnce(): void
    {
        $this->requestCookie = self::PAGE_VARY;
        $this->computedVary = self::FRAGMENT_VARY;

        $this->send();

        self::assertSame(1, $this->proceeded);
        self::assertSame([], $this->written);
    }

    public function testAFragmentWithTheDefaultContextLetsCoreDeleteTheRequestCookie(): void
    {
        $this->requestContext->markFragmentResponse();
        $this->requestCookie = self::PAGE_VARY;

        $this->send();

        self::assertSame(1, $this->proceeded);
        self::assertSame([], $this->written);
    }

    public function testAFragmentWithTheDefaultContextAndNoCookieRunsCore(): void
    {
        $this->requestContext->markFragmentResponse();

        $this->send();

        self::assertSame(1, $this->proceeded);
        self::assertSame([], $this->written);
    }

    public function testAFragmentRenewsTheRequestCookieWithCoreMetadata(): void
    {
        $this->requestContext->markFragmentResponse();
        $this->requestCookie = self::PAGE_VARY;
        $this->computedVary = self::PAGE_VARY;

        $this->send();

        self::assertSame(0, $this->proceeded);
        self::assertCount(1, $this->written);
        [$name, $value, $metadata] = $this->written[0];
        self::assertSame('X-Magento-Vary', $name);
        self::assertSame(self::PAGE_VARY, $value);
        self::assertInstanceOf(SensitiveCookieMetadata::class, $metadata);
        self::assertSame(3600, $metadata->__toArray()['duration'] ?? null, 'the session cookie lifetime');
        self::assertSame('/', $metadata->getPath());
        self::assertSame('Lax', $metadata->getSameSite());
        self::assertTrue($metadata->getHttpOnly());
        self::assertTrue($metadata->getSecure());
    }

    public function testAStaleRequestCookieIsNotRenewed(): void
    {
        $this->requestContext->markFragmentResponse();
        $this->requestCookie = self::PAGE_VARY;
        $this->computedVary = self::FRAGMENT_VARY;

        $this->send();

        self::assertSame(0, $this->proceeded);
        self::assertSame([], $this->written, 'neither renewed nor rewritten by a fragment');
    }

    public function testAnOversizedRequestCookieIsNeverSentBack(): void
    {
        $this->requestContext->markFragmentResponse();
        $this->requestCookie = str_repeat('ab', 65);
        $this->computedVary = $this->requestCookie;

        $this->send();

        self::assertSame([], $this->written);
    }

    public function testAFragmentWithoutARequestCookieSendsNothing(): void
    {
        $this->requestContext->markFragmentResponse();
        $this->computedVary = self::FRAGMENT_VARY;

        $this->send();

        self::assertSame(0, $this->proceeded);
        self::assertSame([], $this->written);
    }

    public function testARequestCookieThatIsNotAVaryHashIsNeverSentBack(): void
    {
        $this->requestContext->markFragmentResponse();
        $this->requestCookie = 'x"; Path=/evil';
        $this->computedVary = self::FRAGMENT_VARY;

        $this->send();

        self::assertSame(0, $this->proceeded);
        self::assertSame([], $this->written);
    }

    public function testAFragmentThatChangedTheVaryContextRunsCore(): void
    {
        $this->requestContext->markFragmentResponse();
        $this->requestContext->markVaryChanged();
        $this->requestCookie = self::PAGE_VARY;
        $this->computedVary = self::FRAGMENT_VARY;

        $this->send();

        self::assertSame(1, $this->proceeded);
        self::assertSame([], $this->written);
    }

    public function testAFailedRenewalIsLogged(): void
    {
        $this->requestContext->markFragmentResponse();
        $cookies = $this->createStub(CookieManagerInterface::class);
        $cookies->method('getCookie')->willReturn(self::PAGE_VARY);
        $cookies->method('setSensitiveCookie')->willThrowException(new \RuntimeException('headers already sent'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('warning')->with(self::stringContains('headers already sent'));
        $this->computedVary = self::PAGE_VARY;

        $this->plugin($cookies, $logger)->aroundSendVary($this->createStub(HttpResponse::class), $this->proceed());

        self::assertSame(0, $this->proceeded);
    }

    private function send(): void
    {
        $cookies = $this->createStub(CookieManagerInterface::class);
        $cookies->method('getCookie')->willReturnCallback(
            fn (string $name) => $name === 'X-Magento-Vary' ? $this->requestCookie : null
        );
        $cookies->method('setSensitiveCookie')->willReturnCallback(
            function (string $name, string $value, ?SensitiveCookieMetadata $metadata = null): void {
                $this->written[] = [$name, $value, $metadata];
            }
        );

        $this->plugin($cookies, $this->createStub(LoggerInterface::class))
            ->aroundSendVary($this->createStub(HttpResponse::class), $this->proceed());
    }

    private function proceed(): callable
    {
        return function (): void {
            $this->proceeded++;
        };
    }

    private function plugin(CookieManagerInterface $cookies, LoggerInterface $logger): SendVaryGuardPlugin
    {
        $httpContext = $this->createStub(HttpContext::class);
        $httpContext->method('getVaryString')->willReturnCallback(fn (): ?string => $this->computedVary);

        $request = $this->createStub(HttpRequest::class);
        $request->method('isSecure')->willReturn(true);
        $metadataFactory = $this->createStub(CookieMetadataFactory::class);
        $metadataFactory->method('createSensitiveCookieMetadata')->willReturnCallback(
            static fn (array $metadata = []) => new SensitiveCookieMetadata($request, $metadata)
        );

        $sessionConfig = $this->createStub(SessionConfig::class);
        $sessionConfig->method('getCookieLifetime')->willReturn(3600);

        return new SendVaryGuardPlugin(
            $this->requestContext,
            $httpContext,
            $cookies,
            $metadataFactory,
            $sessionConfig,
            $logger
        );
    }
}
