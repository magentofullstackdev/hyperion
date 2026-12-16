<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalogMode\Model;

use Magento\Authorization\Model\UserContextInterface;
use Magento\Customer\Api\CustomerRepositoryInterface;
use Magento\Customer\Api\Data\GroupInterface;
use Magento\Framework\GraphQl\Exception\GraphQlAuthorizationException;
use Magento\Framework\ObjectManager\ResetAfterRequestInterface;
use Magento\Framework\Phrase;
use Psr\Log\LoggerInterface;

/**
 * Catalog mode for the REST and GraphQL APIs, active only with `enforce_api` on.
 *
 * The group is the API user's, never a storefront session's: admin and integration
 * users are never restricted, a customer (a customer token, or the storefront session
 * the Lit checkout calls the REST API with) is judged by the group of the account,
 * anyone else as NOT LOGGED IN. A customer whose account cannot be read is let through
 * (logged): the storefront route guard and the order submission checks stay in place.
 *
 * The group of a customer is read once per request.
 */
class ApiRestriction implements ResetAfterRequestInterface
{
    /** @var array<int, int|null> customer id => group id, null when the account could not be read */
    private array $groups = [];

    /**
     * @param Config $config
     * @param GroupPolicy $groupPolicy
     * @param UserContextInterface $userContext
     * @param CustomerRepositoryInterface $customerRepository
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly Config $config,
        private readonly GroupPolicy $groupPolicy,
        private readonly UserContextInterface $userContext,
        private readonly CustomerRepositoryInterface $customerRepository,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * True when the API user may not add to a cart or place an order.
     *
     * @return bool
     */
    public function isRestricted(): bool
    {
        if (!$this->config->isEnabled() || !$this->config->isApiEnforced()) {
            return false;
        }

        $userType = (int) $this->userContext->getUserType();
        if ($userType === UserContextInterface::USER_TYPE_ADMIN
            || $userType === UserContextInterface::USER_TYPE_INTEGRATION
        ) {
            return false;
        }

        $groupId = $this->currentGroupId();

        return $groupId !== null && $this->groupPolicy->isRestricted($groupId);
    }

    /**
     * The refusal sentence, chosen by the API user type (no session involved).
     *
     * @return Phrase
     */
    public function getMessage(): Phrase
    {
        return $this->groupPolicy->getMessage($this->customerId() !== null);
    }

    /**
     * Throws when the API user may not purchase.
     *
     * The exception is an AuthorizationException for REST (HTTP 401 with the message)
     * and a client-safe error of the `graphql-authorization` category for GraphQL. Only
     * the check is fail-open: a failure to evaluate it is logged and lets the call through.
     *
     * @return void
     * @throws GraphQlAuthorizationException
     */
    public function assertCanPurchase(): void
    {
        try {
            $refusal = $this->isRestricted() ? $this->getMessage() : null;
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion catalog mode API check skipped: ' . $e->getMessage());
            return;
        }

        if ($refusal !== null) {
            throw new GraphQlAuthorizationException($refusal);
        }
    }

    /**
     * @inheritDoc
     */
    public function _resetState(): void
    {
        $this->groups = [];
    }

    /**
     * Group of the API user; null when a customer account could not be read.
     *
     * @return int|null
     */
    private function currentGroupId(): ?int
    {
        $customerId = $this->customerId();
        if ($customerId === null) {
            return GroupInterface::NOT_LOGGED_IN_ID;
        }
        if (!array_key_exists($customerId, $this->groups)) {
            try {
                $this->groups[$customerId] = (int) $this->customerRepository->getById($customerId)->getGroupId();
            } catch (\Throwable $e) {
                $this->logger->error(
                    'Hyperion catalog mode API check skipped, customer ' . $customerId . ': ' . $e->getMessage()
                );
                $this->groups[$customerId] = null;
            }
        }

        return $this->groups[$customerId];
    }

    /**
     * The customer id of a customer API user, null for any other user.
     *
     * @return int|null
     */
    private function customerId(): ?int
    {
        if ((int) $this->userContext->getUserType() !== UserContextInterface::USER_TYPE_CUSTOMER) {
            return null;
        }
        $customerId = (int) $this->userContext->getUserId();

        return $customerId > 0 ? $customerId : null;
    }
}
