<?php
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Model;

use Magento\Framework\Phrase;

/**
 * Collects greetings. Extensions add items to the `greetings` argument.
 *
 * @api
 */
class GreetingPool
{
    public const DEFAULT_CODE = 'hello';
    /**
     * @internal A tuning value.
     */
    public const LIMIT = 10;
    private const SECRET = 'not listed';

    /**
     * @param array $greetings
     */
    public function __construct(
        private readonly array $greetings = [],
        private readonly array $fallbacks = [],
        array $data = []
    ) {
    }

    /** A comment with function fake(): void in it. */
    public function get(
        string $code,
        ?Phrase $fallback = null
    ): ?Phrase {
        foreach ($this->greetings as $item) {
            if ($item['code'] === $code && isset($item['label'])) {
                return $item['label'];
            }
        }
        return $fallback;
    }

    /**
     * @internal
     */
    public function reset(): void
    {
    }

    public function _resetState(): void
    {
    }

    protected function helper(): void
    {
    }
}
