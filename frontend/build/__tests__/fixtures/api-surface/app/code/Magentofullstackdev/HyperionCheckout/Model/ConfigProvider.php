<?php
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Model;

use Magento\Checkout\Model\ConfigProviderInterface;

class ConfigProvider implements ConfigProviderInterface
{
    public function getConfig(): array
    {
        return [
            'hyperion' => [
                'baseUrl' => $this->getBaseUrl(['nested' => 1]),
                'checkoutVersion' => '0.0.0',
            ],
        ];
    }
}
