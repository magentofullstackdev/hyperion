<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionMegaMenu\Model\ResourceModel;

use Magento\Framework\DB\Adapter\AdapterInterface;
use Magento\Framework\Exception\LocalizedException;
use Psr\Log\LoggerInterface;

/**
 * Runs the writes of one builder operation (a store value save, a move, a
 * delete, an import) in one database transaction: everything is written or
 * nothing is. A failure is rolled back and logged; the caller receives a
 * LocalizedException, the message the builder shows. Nested calls join the
 * transaction of the outer one.
 */
class TransactionRunner
{
    public function __construct(
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * @template T
     * @param callable(): T $work
     * @param string $operation what the work does, for the log
     * @return T
     * @throws LocalizedException
     */
    public function run(AdapterInterface $connection, callable $work, string $operation): mixed
    {
        $connection->beginTransaction();
        try {
            $result = $work();
            $connection->commit();

            return $result;
        } catch (LocalizedException $e) {
            $connection->rollBack();
            $this->logger->warning('Hyperion mega menu: ' . $operation . ' refused: ' . $e->getMessage());
            throw $e;
        } catch (\Throwable $e) {
            $connection->rollBack();
            $this->logger->error('Hyperion mega menu: ' . $operation . ' failed: ' . $e->getMessage(), ['exception' => $e]);
            throw new LocalizedException(__('Something went wrong, see the log.'), $e instanceof \Exception ? $e : null);
        }
    }
}
