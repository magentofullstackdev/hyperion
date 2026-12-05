<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\Block\Adminhtml\Form\Field;

use Magento\Config\Block\System\Config\Form\Field\FieldArray\AbstractFieldArray;

/**
 * Rows of `hyperion_delivery/slots/rows`: one delivery time slot each.
 */
class Slots extends AbstractFieldArray
{
    /**
     * Declare the columns.
     *
     * @return void
     */
    protected function _prepareToRender()
    {
        $this->addColumn('code', ['label' => __('Code'), 'class' => 'required-entry validate-code']);
        $this->addColumn('label', ['label' => __('Label'), 'class' => 'required-entry']);
        $this->addColumn('from', ['label' => __('Start time'), 'size' => 5]);
        $this->addColumn('to', ['label' => __('End time'), 'size' => 5]);
        $this->addColumn('weekdays', ['label' => __('Weekdays')]);
        $this->addColumn('methods', ['label' => __('Methods')]);
        $this->_addAfter = false;
        $this->_addButtonLabel = (string) __('Add Slot');
    }
}
