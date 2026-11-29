<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\Plugin\Customer;

use Magento\Customer\Model\Session as CustomerSession;
use Magentofullstackdev\HyperionCore\Model\Session\StateMarker;
use Magentofullstackdev\HyperionCore\Plugin\Customer\StateMarkerPlugin;
use PHPUnit\Framework\TestCase;

/**
 * A sign in sets the session marker, a sign out removes it; the session's own result is kept.
 */
class StateMarkerPluginTest extends TestCase
{
    public function testSigningInWithCustomerDataSetsTheMarker(): void
    {
        $marker = $this->createMock(StateMarker::class);
        $marker->expects(self::once())->method('mark');
        $marker->expects(self::never())->method('clear');
        $session = $this->createStub(CustomerSession::class);

        self::assertSame($session, (new StateMarkerPlugin($marker))->afterSetCustomerDataAsLoggedIn($session, $session));
    }

    public function testSigningInWithACustomerModelSetsTheMarker(): void
    {
        $marker = $this->createMock(StateMarker::class);
        $marker->expects(self::once())->method('mark');
        $session = $this->createStub(CustomerSession::class);

        self::assertSame($session, (new StateMarkerPlugin($marker))->afterSetCustomerAsLoggedIn($session, $session));
    }

    public function testSigningOutRemovesTheMarker(): void
    {
        $marker = $this->createMock(StateMarker::class);
        $marker->expects(self::once())->method('clear');
        $marker->expects(self::never())->method('mark');
        $session = $this->createStub(CustomerSession::class);

        self::assertSame($session, (new StateMarkerPlugin($marker))->afterLogout($session, $session));
    }
}
