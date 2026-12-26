<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Test\Unit\I18n;

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/**
 * Magento merges the dictionaries of every module into one list keyed by the
 * English source, so a source of one common word also translates the same word
 * of every other module of the store.
 */
class CatalogTest extends TestCase
{
    private const DIRECTORY = __DIR__ . '/../../../i18n';

    /**
     * Words of the bank account form that mean something else elsewhere: each
     * one is written with "account" in the form and in the catalogs.
     */
    private const BARE_BANK_ACCOUNT_WORDS = ['Checking', 'Savings', 'Personal', 'Business'];

    #[DataProvider('locales')]
    public function testNoCatalogClaimsABareBankAccountWord(string $locale): void
    {
        self::assertSame(
            [],
            array_values(array_intersect(self::BARE_BANK_ACCOUNT_WORDS, $this->sources($locale)))
        );
    }

    #[DataProvider('locales')]
    public function testACatalogListsTheEnglishSourcesOnceAndInTheSameOrder(string $locale): void
    {
        $sources = $this->sources($locale);

        self::assertSame($this->sources('en_US'), $sources);
        self::assertSame(array_values(array_unique($sources)), $sources);
    }

    /**
     * @return array<string, array{string}>
     */
    public static function locales(): array
    {
        $locales = [];
        foreach (glob(self::DIRECTORY . '/*.csv') ?: [] as $file) {
            $locale = basename($file, '.csv');
            $locales[$locale] = [$locale];
        }
        return $locales;
    }

    /**
     * @return list<string>
     */
    private function sources(string $locale): array
    {
        $handle = fopen(self::DIRECTORY . '/' . $locale . '.csv', 'rb');
        self::assertIsResource($handle);
        $sources = [];
        while (($row = fgetcsv($handle, null, ',', '"', '"')) !== false) {
            self::assertCount(2, $row, 'A row of ' . $locale . ' does not hold a source and a translation');
            $sources[] = (string) $row[0];
        }
        fclose($handle);
        return $sources;
    }
}
