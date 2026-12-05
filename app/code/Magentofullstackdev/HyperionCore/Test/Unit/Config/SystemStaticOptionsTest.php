<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\Config;

use PHPUnit\Framework\TestCase;

/**
 * A static `<option>` of a `system.xml` field needs a value: the platform
 * reads `value` of every static option without a check, so an option that
 * only carries a label ("-- Please Select --") stops the whole configuration
 * section with a PHP warning. A list that needs an empty choice uses a source
 * model instead. The test reads the `system.xml` of every module that sits
 * next to this one.
 *
 * @coversNothing
 */
class SystemStaticOptionsTest extends TestCase
{
    public function testEveryStaticOptionOfEverySystemXmlHasAValue(): void
    {
        $own = dirname(__DIR__, 3) . '/etc/adminhtml/system.xml';
        $files = glob(dirname(__DIR__, 4) . '/*/etc/adminhtml/system.xml') ?: [];
        if (!in_array($own, $files, true)) {
            $files[] = $own;
        }

        $withoutValue = [];
        $fields = 0;
        foreach ($files as $file) {
            $xml = simplexml_load_file($file);
            self::assertNotFalse($xml, $file . ' is not readable XML');
            foreach ($xml->xpath('//field') ?: [] as $field) {
                $fields++;
                foreach ($field->xpath('options/option') ?: [] as $option) {
                    if (trim((string) $option) === '') {
                        $withoutValue[] = basename(dirname($file, 3)) . ': ' . $field['id'] . ' / ' . $option['label'];
                    }
                }
            }
        }

        self::assertGreaterThan(0, $fields, 'no field was read');
        self::assertSame([], $withoutValue, 'static options without a value');
    }
}
