<?php
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Model;

/**
 * Not public: the word @api inside a sentence is no tag.
 */
class Hidden
{
    public const LIMIT = 5;

    public function run(): void
    {
    }

    /**
     * @api
     */
    public function describe(): string
    {
        return '';
    }
}
