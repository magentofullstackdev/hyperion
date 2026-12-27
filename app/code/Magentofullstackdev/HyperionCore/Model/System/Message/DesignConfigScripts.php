<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Model\System\Message;

use Magento\Framework\AuthorizationInterface;
use Magento\Framework\Escaper;
use Magento\Framework\Notification\MessageInterface;
use Magentofullstackdev\HyperionCore\Model\Design\InlineScriptFields;

/**
 * Admin system message: a script pasted into the design configuration.
 *
 * Such a script runs on every page without the cookie consent and without a
 * load policy, and the checkout page refuses it when it is inline. The
 * message names the fields and the store views, only to admin users allowed
 * to see the Hyperion configuration. The admin prints a system message as
 * markup, so the names are escaped. The identity is a hash of the listed
 * pairs, so a changed list shows again as a new message.
 */
class DesignConfigScripts implements MessageInterface
{
    public const ACL_RESOURCE = 'Magentofullstackdev_HyperionCore::config';

    /** The store views named in the text; the rest is counted. */
    public const MAX_LISTED = 10;

    /** @var list<array{path: string, store: string, store_id: int}>|null */
    private ?array $pairs = null;

    /**
     * @param InlineScriptFields $fields
     * @param AuthorizationInterface $authorization
     * @param Escaper $escaper
     */
    public function __construct(
        private readonly InlineScriptFields $fields,
        private readonly AuthorizationInterface $authorization,
        private readonly Escaper $escaper
    ) {
    }

    /**
     * @inheritdoc
     */
    public function getIdentity()
    {
        $key = [];
        foreach ($this->getPairs() as $pair) {
            $key[] = $pair['store_id'] . ':' . $pair['path'];
        }
        return 'hyperion_core_design_config_scripts_' . sha1(implode(',', $key));
    }

    /**
     * @inheritdoc
     */
    public function isDisplayed()
    {
        return $this->authorization->isAllowed(self::ACL_RESOURCE) && $this->getPairs() !== [];
    }

    /**
     * @inheritdoc
     */
    public function getText()
    {
        $fields = [];
        $stores = [];
        foreach ($this->getPairs() as $pair) {
            $fields[$pair['path']] = (string) $this->escaper->escapeHtml($this->getFieldLabel($pair['path']));
            $stores[$pair['store_id']] = (string) $this->escaper->escapeHtml($pair['store']);
        }
        $list = implode(', ', array_slice($stores, 0, self::MAX_LISTED));
        $more = count($stores) - self::MAX_LISTED;
        if ($more > 0) {
            $list .= ' ' . __('and %1 more', $more);
        }
        return (string)__(
            'Hyperion: the design configuration holds a script in %1 (%2). It loads on every page without the cookie'
            . ' consent and without a load policy, and the checkout page refuses inline scripts. Use a Google Tag'
            . ' Manager container or a module instead: see docs/third-party-scripts.md of the theme.',
            implode(', ', $fields),
            $list
        );
    }

    /**
     * @inheritdoc
     */
    public function getSeverity()
    {
        // The lowest severity the admin lists: its message bar counts critical and major messages only.
        return self::SEVERITY_MAJOR;
    }

    /**
     * Label of the field in the design configuration form of the admin.
     *
     * @param string $path
     * @return string
     */
    private function getFieldLabel(string $path): string
    {
        return (string)($path === InlineScriptFields::PATH_HEAD_INCLUDES
            ? __('Scripts and Style Sheets')
            : __('Miscellaneous HTML'));
    }

    /**
     * The reader's answer, read once per request.
     *
     * @return list<array{path: string, store: string, store_id: int}>
     */
    private function getPairs(): array
    {
        return $this->pairs ??= $this->fields->getPairs();
    }
}
