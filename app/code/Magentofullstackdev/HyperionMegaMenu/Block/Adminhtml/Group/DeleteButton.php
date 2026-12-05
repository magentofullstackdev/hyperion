<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionMegaMenu\Block\Adminhtml\Group;

use Magento\Framework\View\Element\UiComponent\Control\ButtonProviderInterface;

class DeleteButton extends GenericButton implements ButtonProviderInterface
{
    /**
     * @return array<string, mixed>
     */
    public function getButtonData(): array
    {
        if ($this->getGroupId() <= 0) {
            return [];
        }

        // Both values end up inside single quoted JavaScript strings of the onclick attribute.
        $escaper = $this->context->getEscaper();
        $confirmation = $escaper->escapeJs((string) __('Delete this menu group and every item in it?'));
        $url = $escaper->escapeJs($this->getUrl('*/*/delete', ['group_id' => $this->getGroupId()]));

        return [
            'label' => __('Delete Group'),
            'class' => 'delete',
            'on_click' => 'deleteConfirm(\'' . $confirmation . '\', \'' . $url . '\', {data: {}})',
            'sort_order' => 20,
        ];
    }
}
