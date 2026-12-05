<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionMegaMenu\Test\Unit;

use Magento\Framework\DB\Adapter\AdapterInterface;
use Magento\Framework\DB\Select;

/**
 * A database connection double for the resource model tests: every write and
 * transaction call is recorded in order (`$dbCalls`), every select records its
 * parts (table, columns, where conditions with their values, group) and a
 * fetch is answered by a callback that receives the fetch method and those parts.
 */
trait RecordingConnectionTrait
{
    /** @var list<array{0: string, 1: array<int, mixed>}> */
    private array $dbCalls = [];

    /** @var \SplObjectStorage<Select, array<string, mixed>>|null */
    private ?\SplObjectStorage $selectParts = null;

    /**
     * @param \Closure(string, array<string, mixed>): mixed $answer
     * @param string|null $failOn a write or transaction method that throws
     */
    private function recordingConnection(\Closure $answer, ?string $failOn = null): AdapterInterface
    {
        $this->selectParts ??= new \SplObjectStorage();
        $connection = $this->createStub(AdapterInterface::class);
        $connection->method('select')->willReturnCallback(fn (): Select => $this->recordingSelect());
        foreach (['fetchAll', 'fetchCol', 'fetchPairs', 'fetchOne', 'fetchRow'] as $method) {
            $connection->method($method)->willReturnCallback(
                fn ($select) => $answer($method, $this->partsOf($select))
            );
        }
        foreach (['beginTransaction', 'commit', 'rollBack'] as $method) {
            $connection->method($method)->willReturnCallback(
                function () use ($method, $failOn, $connection): AdapterInterface {
                    $this->dbCalls[] = [$method, []];
                    if ($method === $failOn) {
                        throw new \RuntimeException('Lock wait timeout exceeded');
                    }

                    return $connection;
                }
            );
        }
        foreach (['insert', 'insertMultiple', 'insertOnDuplicate', 'update', 'delete'] as $method) {
            $connection->method($method)->willReturnCallback(
                function (...$args) use ($method, $failOn): int {
                    $this->dbCalls[] = [$method, $args];
                    if ($method === $failOn) {
                        throw new \RuntimeException('Lock wait timeout exceeded');
                    }

                    return $method === 'insertMultiple' ? count($args[1]) : 1;
                }
            );
        }

        return $connection;
    }

    /**
     * A select that records its parts; `$initial` presets them (a collection's select).
     *
     * @param array<string, mixed> $initial
     */
    private function recordingSelect(array $initial = []): Select
    {
        $this->selectParts ??= new \SplObjectStorage();
        $select = $this->createStub(Select::class);
        $this->selectParts[$select] = $initial + ['from' => null, 'columns' => [], 'where' => [], 'group' => []];
        $record = function (string $part, mixed $value, bool $append) use ($select): Select {
            $parts = $this->selectParts[$select];
            if ($append) {
                $parts[$part][] = $value;
            } else {
                $parts[$part] = $value;
            }
            $this->selectParts[$select] = $parts;

            return $select;
        };
        $select->method('from')->willReturnCallback(static function ($name, $cols = '*') use ($record): Select {
            $record('columns', $cols, false);

            return $record('from', is_array($name) ? (string) reset($name) : (string) $name, false);
        });
        $select->method('where')->willReturnCallback(
            static fn ($cond, $value = null): Select => $record('where', [$cond, $value], true)
        );
        $select->method('columns')->willReturnCallback(static fn ($cols = '*'): Select => $record('columns', $cols, false));
        $select->method('group')->willReturnCallback(static fn ($spec): Select => $record('group', $spec, true));
        $select->method('join')->willReturnCallback(static fn ($name): Select => $record('join', $name, true));
        $select->method('order')->willReturnSelf();
        $select->method('reset')->willReturnSelf();

        return $select;
    }

    /**
     * @return array<string, mixed>
     */
    private function partsOf(mixed $select): array
    {
        return $select instanceof Select && $this->selectParts !== null && $this->selectParts->offsetExists($select)
            ? $this->selectParts[$select]
            : [];
    }

    /**
     * The value bound to the first where condition that starts with the given text.
     */
    private static function whereValue(array $parts, string $condition): mixed
    {
        foreach ($parts['where'] ?? [] as [$cond, $value]) {
            if (str_starts_with((string) $cond, $condition)) {
                return $value;
            }
        }

        return null;
    }

    /**
     * @return list<string> the recorded write and transaction methods, in order
     */
    private function dbMethods(): array
    {
        return array_column($this->dbCalls, 0);
    }

    /**
     * @return list<array<int, mixed>> the arguments of every recorded call of a method
     */
    private function dbArgs(string $method): array
    {
        $calls = [];
        foreach ($this->dbCalls as [$name, $args]) {
            if ($name === $method) {
                $calls[] = $args;
            }
        }

        return $calls;
    }
}
