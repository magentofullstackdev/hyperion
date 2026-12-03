<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\Block\Adminhtml\Form\Field;

use Magento\Config\Block\System\Config\Form\Field\FieldArray\AbstractFieldArray;

/**
 * Rows of `hyperion_delivery/date/methods`: a method pattern with its own
 * first selectable day and number of selectable days.
 */
class DateMethods extends AbstractFieldArray
{
    /**
     * Declare the columns.
     *
     * @return void
     */
    protected function _prepareToRender()
    {
        $this->addColumn('pattern', ['label' => __('Method'), 'class' => 'required-entry']);
        $this->addColumn('first_day_offset', [
            'label' => __('First Selectable Day'),
            'class' => 'validate-digits',
            'size' => 4,
        ]);
        $this->addColumn('horizon_days', [
            'label' => __('Selectable Days'),
            'class' => 'validate-digits',
            'size' => 4,
        ]);
        $this->_addAfter = false;
        $this->_addButtonLabel = (string) __('Add Method');
    }
}
