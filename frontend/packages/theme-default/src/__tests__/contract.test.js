// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// The list `hyperion doctor` compares template overrides with.

import { describe, expect, test } from 'vitest';
import { printedAttributes, readAttributes, templateId } from '../../../../build/contract/generate.mjs';
import contract from '../js/lib/contract.json';

describe('the template contract', () => {
    test('names what a template prints and leaves its comments out', () => {
        expect(printedAttributes('<?php /* data-hyperion-old */\n// data-hyperion-note\n?><!-- data-hyperion-gone --><a data-hyperion-atc x-data-hyperion-no data-hyperion-part-<?= $x ?>="">')).toEqual(['data-hyperion-atc']);
    });

    test('a comment does not join the text on its two sides', () => {
        expect(printedAttributes('<a data-hyperion-atc<!-- x -->-busy>')).toEqual(['data-hyperion-atc']);
        expect(printedAttributes('<a data-hyperion-atc/* x */-busy>')).toEqual(['data-hyperion-atc']);
    });

    test('reads selectors and dataset keys', () => {
        expect(readAttributes("el.matches('[data-hyperion-atc]') && el.dataset.hyperionTileName")).toEqual(['data-hyperion-atc', 'data-hyperion-tile-name']);
    });

    test('templates are named by their Magento id', () => {
        expect(templateId('/x/app/design/frontend/Magentofullstackdev/hyperion/Magento_Catalog/templates/product/view.phtml')).toBe('Magento_Catalog::product/view.phtml');
        expect(templateId('app/code/Magentofullstackdev/HyperionCore/view/frontend/templates/head/scripts.phtml')).toBe('Magentofullstackdev_HyperionCore::head/scripts.phtml');
        expect(templateId('app/code/Magentofullstackdev/HyperionCore/ViewModel/Pricing.php')).toBeNull();
    });

    test('the committed list covers the templates child themes override most', () => {
        expect(contract.attributes['Magento_Catalog::product/view.phtml']).toContain('data-hyperion-atc');
        expect(contract.fold.product).toContain('Magento_Catalog::product/view.phtml');
        expect(contract.fold.common).toContain('Magento_Theme::html/header.phtml');
        expect(Object.values(contract.fold).every((ids) => ids.length > 0)).toBe(true);
    });
});
