<?php
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Model;

/**
 * @internal The class is not public; its `paths` argument is (see the constructor).
 */
class PublicRouteRegistry
{
    /**
     * @api
     * @param string[] $paths
     */
    public function __construct(private readonly array $paths = [])
    {
    }
}
