<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionImage\Plugin\Email;

use Magento\Email\Model\Template;
use Magentofullstackdev\HyperionImage\Model\EmailRenderState;

/**
 * Marks the processing of an email template (`EmailRenderState`), so the
 * CMS blocks the email includes keep their plain `<img>`.
 */
class TemplatePlugin
{
    public function __construct(
        private readonly EmailRenderState $state
    ) {
    }

    /**
     * @param Template $subject
     * @param callable $proceed
     * @return mixed the processed template, unchanged
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function aroundProcessTemplate(Template $subject, callable $proceed)
    {
        $this->state->enter();
        try {
            return $proceed();
        } finally {
            $this->state->leave();
        }
    }
}
