<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
// Fixtures for the live check of the Mage-OS 4 modules (e2e/pw-mageos4.mjs). Runs inside php-fpm as www-data:
//   php /tmp/mageos4-fixture.php /var/www/html --apply <customer email>
//       a FAQ group `hyperion-e2e-faq` of the MageOS_Faq module (three entries, one whose text holds markup) and the
//       CMS page /hyperion-mageos4-check with the module's FAQ widget; two orders of two units of 24-MB01 and one of
//       24-WB04 paid by check / money order, invoiced and shipped (status complete, the status the returns module
//       accepts by default): one of the customer with that email (created before by customer-fixture.php), one of a
//       guest. What was created is kept in var/hyperion-e2e-mageos4-fixture.json until --remove.
//   php /tmp/mageos4-fixture.php /var/www/html --remove
//       deletes the FAQ group and the page, the return requests made on the two orders (with their items, comments
//       and attachment rows) and the passkeys of the customer; the orders stay, as the orders of every other check.
// Idempotent both ways. The caller flushes the caches. The last output line is a JSON object.
declare(strict_types=1);

$root = $argv[1] ?? '/var/www/html';
$action = (string) ($argv[2] ?? '');
$email = (string) ($argv[3] ?? '');
if (!in_array($action, ['--apply', '--remove'], true) || ($action === '--apply' && $email === '')) {
    echo json_encode(['applied' => false, 'reason' => 'usage: mageos4-fixture.php <root> --apply <customer email> | <root> --remove']) . "\n";
    exit(2);
}
require $root . '/app/bootstrap.php';
$bootstrap = \Magento\Framework\App\Bootstrap::create($root, $_SERVER);
$om = $bootstrap->getObjectManager();
$om->get(\Magento\Framework\App\State::class)->setAreaCode('frontend');
$resource = $om->get(\Magento\Framework\App\ResourceConnection::class);
$db = $resource->getConnection();
$t = static fn (string $name): string => $resource->getTableName($name);
$stateFile = $root . '/var/hyperion-e2e-mageos4-fixture.json';
$state = is_file($stateFile) ? (json_decode((string) file_get_contents($stateFile), true) ?: []) : [];

const FAQ_GROUP = 'hyperion-e2e-faq';
const PAGE = 'hyperion-mageos4-check';
const FAQS = [
    ['How long does delivery take?', 'Two to four working days.'],
    ['Can I return an item?', 'Yes, within thirty days of the delivery.'],
    ['Is <b>markup</b> shown as text?', 'It is: <i>this answer</i> prints its angle brackets.'],
];

$pageRepo = $om->get(\Magento\Cms\Api\PageRepositoryInterface::class);
$criteria = static fn () => $om->create(\Magento\Framework\Api\SearchCriteriaBuilder::class);
$findPages = static fn (): array => $pageRepo->getList($criteria()->addFilter('identifier', PAGE)->create())->getItems();
$hasTable = static fn (string $name): bool => $db->isTableExists($t($name));

if ($action === '--remove') {
    $out = ['removed' => true];
    if ($hasTable('mageos_faq')) {
        $out['faqs'] = $db->delete($t('mageos_faq'), ['identifier = ?' => FAQ_GROUP]);
    }
    foreach ($findPages() as $page) {
        $pageRepo->delete($page);
        $out['page'] = true;
    }
    $orderIds = array_values(array_filter(array_map('intval', [$state['orders']['customer']['id'] ?? 0, $state['orders']['guest']['id'] ?? 0])));
    if ($orderIds && $hasTable('rma_entity')) {
        $rmaIds = $db->fetchCol($db->select()->from($t('rma_entity'), ['entity_id'])->where('order_id IN (?)', $orderIds));
        if ($rmaIds) {
            // The child tables name their request `rma_id`; rows a foreign key already removed are simply not there.
            foreach (['rma_attachment', 'rma_comment', 'rma_item'] as $child) {
                if ($hasTable($child) && $db->tableColumnExists($t($child), 'rma_id')) {
                    $db->delete($t($child), ['rma_id IN (?)' => $rmaIds]);
                }
            }
            $out['returns'] = $db->delete($t('rma_entity'), ['entity_id IN (?)' => $rmaIds]);
        }
    }
    $customerId = (int) ($state['customer_id'] ?? 0);
    if ($customerId && $hasTable('passkey_credential')) {
        $out['passkeys'] = $db->delete($t('passkey_credential'), ['customer_id = ?' => $customerId]);
    }
    if (is_file($stateFile)) {
        unlink($stateFile);
    }
    echo json_encode($out) . "\n";
    exit(0);
}

$storeManager = $om->get(\Magento\Store\Model\StoreManagerInterface::class);
$store = $storeManager->getDefaultStoreView();
$storeManager->setCurrentStore($store->getId());
$customer = $om->get(\Magento\Customer\Api\CustomerRepositoryInterface::class)->get($email, (int) $store->getWebsiteId());
$out = ['applied' => true, 'customer_id' => (int) $customer->getId(), 'faq' => ['identifier' => FAQ_GROUP, 'entries' => FAQS], 'page' => '/' . PAGE];

if ($hasTable('mageos_faq')) {
    $db->delete($t('mageos_faq'), ['identifier = ?' => FAQ_GROUP]);
    foreach (FAQS as $position => [$question, $answer]) {
        $db->insert($t('mageos_faq'), ['identifier' => FAQ_GROUP, 'store_id' => 0, 'question' => $question, 'answer' => $answer, 'sort_order' => $position + 1, 'is_active' => 1]);
    }
}
$existing = $findPages();
$page = $existing ? reset($existing) : $om->get(\Magento\Cms\Model\PageFactory::class)->create();
$page->setIdentifier(PAGE)->setTitle('Hyperion Mage-OS 4 check')->setPageLayout('1column')->setStores([0])->setIsActive(true)
    ->setContent('<p>Hyperion e2e FAQ widget.</p>{{widget type="MageOS\\Faq\\Block\\Widget\\FaqList" identifier="' . FAQ_GROUP . '" heading="Hyperion e2e questions"}}');
$pageRepo->save($page);

$region = $om->get(\Magento\Directory\Model\RegionFactory::class)->create()->loadByCode('MI', 'US');
$address = [
    'firstname' => 'Hyperion', 'lastname' => 'Returner', 'street' => '6146 Honey Bluff Parkway', 'city' => 'Calder',
    'country_id' => 'US', 'region' => 'Michigan', 'region_id' => (int) $region->getId(), 'postcode' => '49628',
    'telephone' => '5553334444', 'save_in_address_book' => 0,
];
$placeOrder = static function (?int $customerId, string $orderEmail) use ($om, $store, $address): \Magento\Sales\Api\Data\OrderInterface {
    $cartManagement = $om->get(\Magento\Quote\Api\CartManagementInterface::class);
    $cartRepo = $om->get(\Magento\Quote\Api\CartRepositoryInterface::class);
    $products = $om->get(\Magento\Catalog\Api\ProductRepositoryInterface::class);
    $cartId = $customerId ? $cartManagement->createEmptyCartForCustomer($customerId) : $cartManagement->createEmptyCart();
    $quote = $cartRepo->get($cartId);
    $quote->setStore($store);
    $quote->removeAllItems();
    if (!$customerId) {
        $quote->setCustomerEmail($orderEmail)->setCustomerIsGuest(true)->setCheckoutMethod('guest')
            ->setCustomerFirstname($address['firstname'])->setCustomerLastname($address['lastname']);
    }
    foreach (['24-MB01' => 2, '24-WB04' => 1] as $sku => $qty) {
        $quote->addProduct($products->get($sku, false, (int) $store->getId(), true), new \Magento\Framework\DataObject(['qty' => $qty]));
    }
    $quote->getBillingAddress()->addData($address + ['email' => $orderEmail]);
    $quote->getShippingAddress()->addData($address + ['email' => $orderEmail])
        ->setCollectShippingRates(true)->collectShippingRates()->setShippingMethod('flatrate_flatrate');
    $quote->getPayment()->importData(['method' => 'checkmo']);
    $quote->collectTotals();
    $cartRepo->save($quote);
    $order = $om->get(\Magento\Sales\Api\OrderRepositoryInterface::class)->get((int) $cartManagement->placeOrder($cartId));

    $transactions = $om->get(\Magento\Framework\DB\TransactionFactory::class);
    if ($order->canInvoice()) {
        $invoice = $om->get(\Magento\Sales\Model\Service\InvoiceService::class)->prepareInvoice($order);
        $invoice->setRequestedCaptureCase(\Magento\Sales\Model\Order\Invoice::CAPTURE_OFFLINE);
        $invoice->register();
        $invoice->getOrder()->setIsInProcess(true);
        $transactions->create()->addObject($invoice)->addObject($invoice->getOrder())->save();
    }
    if ($order->canShip()) {
        $convert = $om->get(\Magento\Sales\Model\Convert\Order::class);
        $shipment = $convert->toShipment($order);
        foreach ($order->getAllItems() as $orderItem) {
            if (!$orderItem->getQtyToShip() || $orderItem->getIsVirtual()) {
                continue;
            }
            $shipment->addItem($convert->itemToShipmentItem($orderItem)->setQty($orderItem->getQtyToShip()));
        }
        $shipment->register();
        $shipment->getOrder()->setIsInProcess(true);
        $transactions->create()->addObject($shipment)->addObject($shipment->getOrder())->save();
    }

    return $om->create(\Magento\Sales\Model\Order::class)->load((int) $order->getEntityId());
};
$describe = static fn (\Magento\Sales\Api\Data\OrderInterface $order, string $orderEmail): array => [
    'id' => (int) $order->getEntityId(), 'increment_id' => (string) $order->getIncrementId(), 'status' => (string) $order->getStatus(),
    'email' => $orderEmail, 'lastname' => $address['lastname'], 'postcode' => $address['postcode'],
];

// A second --apply keeps the orders the first one placed.
$orders = $state['orders'] ?? [];
try {
    if (empty($orders['customer']['id'])) {
        $orders['customer'] = $describe($placeOrder((int) $customer->getId(), $email), $email);
    }
    if (empty($orders['guest']['id'])) {
        $guestEmail = 'hyperion.e2e.mageos4.guest.' . time() . '@example.com';
        $orders['guest'] = $describe($placeOrder(null, $guestEmail), $guestEmail);
    }
} catch (\Throwable $e) {
    $out['applied'] = false;
    $out['reason'] = get_class($e) . ': ' . $e->getMessage();
}
$out['orders'] = $orders;
file_put_contents($stateFile, json_encode(['customer_id' => $out['customer_id'], 'orders' => $orders]));
echo json_encode($out) . "\n";
exit($out['applied'] ? 0 : 1);
