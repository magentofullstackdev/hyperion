<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\ViewModel;

use Magento\Framework\Module\Manager as ModuleManager;
use Magento\Framework\ObjectManagerInterface;
use Magento\Framework\View\Element\Block\ArgumentInterface;
use Psr\Log\LoggerInterface;

/**
 * Read model over Magento's reCAPTCHA configuration for the storefront.
 *
 * Magento's own frontend implementation (Magento_ReCaptchaFrontendUi) is a
 * Knockout / RequireJS component, which Hyperion does not ship. The
 * backend side (per-form observers, the webapi validators, the Google
 * siteverify call) is framework-agnostic and is reused as is: the theme
 * only has to put a `g-recaptcha-response` value into the POST body (or
 * an `X-ReCaptcha` header for REST calls). This view model tells the
 * templates and the checkout config provider what to render for a given
 * form key (`customer_login`, `contact`, `place_order`, ...).
 *
 * Magento_ReCaptchaUi is optional: its three resolvers are looked up by
 * class name, and only while the module is enabled. Without it every form
 * answers "no reCAPTCHA".
 *
 * @internal Mirrors the settings `<hyperion-recaptcha>` reads.
 */
class Recaptcha implements ArgumentInterface
{
    public const TYPE_V3 = 'recaptcha_v3';
    public const TYPE_V2_CHECKBOX = 'recaptcha';
    public const TYPE_V2_INVISIBLE = 'invisible';

    /** Client-side type names understood by <hyperion-recaptcha>. */
    private const CLIENT_TYPES = [
        self::TYPE_V3 => 'v3',
        self::TYPE_V2_CHECKBOX => 'v2-checkbox',
        self::TYPE_V2_INVISIBLE => 'v2-invisible',
    ];

    private const MODULE = 'Magento_ReCaptchaUi';

    private const IS_CAPTCHA_ENABLED = 'Magento\\ReCaptchaUi\\Model\\IsCaptchaEnabledInterface';

    private const UI_CONFIG_RESOLVER = 'Magento\\ReCaptchaUi\\Model\\UiConfigResolverInterface';

    private const CAPTCHA_TYPE_RESOLVER = 'Magento\\ReCaptchaUi\\Model\\CaptchaTypeResolverInterface';

    /**
     * @param ModuleManager $moduleManager
     * @param ObjectManagerInterface $objectManager
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly ModuleManager $moduleManager,
        private readonly ObjectManagerInterface $objectManager,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * Whether the form carries a reCAPTCHA (false without Magento_ReCaptchaUi).
     *
     * @param string $formKey
     * @return bool
     */
    public function isEnabledFor(string $formKey): bool
    {
        if (!$this->moduleManager->isEnabled(self::MODULE)) {
            return false;
        }
        try {
            return (bool) $this->call(self::IS_CAPTCHA_ENABLED, 'isCaptchaEnabledFor', $formKey);
        } catch (\Throwable $e) {
            $this->logger->warning('Recaptcha::isEnabledFor(' . $formKey . ')', ['exception' => $e]);
            return false;
        }
    }

    /**
     * Magento's type code for the form (`recaptcha_v3`, `recaptcha`,
     * `invisible`), or an empty string when the form has no reCAPTCHA.
     *
     * @param string $formKey
     * @return string
     */
    public function getTypeFor(string $formKey): string
    {
        if (!$this->isEnabledFor($formKey)) {
            return '';
        }
        try {
            return (string) ($this->call(self::CAPTCHA_TYPE_RESOLVER, 'getCaptchaTypeFor', $formKey) ?? '');
        } catch (\Throwable $e) {
            $this->logger->warning('Recaptcha::getTypeFor(' . $formKey . ')', ['exception' => $e]);
            return '';
        }
    }

    /**
     * The UI config Magento computes for the form: `['rendering' =>
     * ['sitekey' => ..., ...], 'invisible' => bool]`. Empty when disabled.
     *
     * @param string $formKey
     * @return array<string, mixed>
     */
    public function getUiConfig(string $formKey): array
    {
        if (!$this->isEnabledFor($formKey)) {
            return [];
        }
        try {
            return (array) $this->call(self::UI_CONFIG_RESOLVER, 'get', $formKey);
        } catch (\Throwable $e) {
            $this->logger->warning('Recaptcha::getUiConfig(' . $formKey . ')', ['exception' => $e]);
            return [];
        }
    }

    /**
     * Flattened attributes for the <hyperion-recaptcha> element, or an
     * empty array when the form has no reCAPTCHA or no site key.
     *
     * @param string $formKey
     * @return array{siteKey: string, type: string, action: string, badge: string, theme: string, size: string, hl: string}|array{}
     */
    public function getClientConfig(string $formKey): array
    {
        $type = $this->getTypeFor($formKey);
        if ($type === '') {
            return [];
        }
        $rendering = (array) ($this->getUiConfig($formKey)['rendering'] ?? []);
        $siteKey = (string) ($rendering['sitekey'] ?? '');
        if ($siteKey === '') {
            return [];
        }

        return [
            'siteKey' => $siteKey,
            'type' => self::CLIENT_TYPES[$type] ?? 'v3',
            'action' => $formKey,
            'badge' => (string) ($rendering['badge'] ?? 'bottomright'),
            'theme' => (string) ($rendering['theme'] ?? 'light'),
            'size' => (string) ($rendering['size'] ?? 'normal'),
            'hl' => (string) ($rendering['hl'] ?? ''),
        ];
    }

    /**
     * Call a method of a Magento_ReCaptchaUi service, resolved by its interface name.
     *
     * @param string $interface
     * @param string $method
     * @param string $formKey
     * @return mixed
     */
    private function call(string $interface, string $method, string $formKey): mixed
    {
        return $this->objectManager->get($interface)->{$method}($formKey);
    }
}
