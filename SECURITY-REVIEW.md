# Backend Security Review

This report records the findings from a static review of order creation, inventory changes, and payment processing. It is not a certification that every endpoint, configuration, or operational behavior is issue-free.

| # | Severity | File | Lines | Vulnerability | Confidence |
|---|----------|------|-------|---------------|------------|
| 1 | 🟠 HIGH | `src/modules/orders/orders.service.ts`; `src/modules/payments/payments.service.ts`; `src/modules/payments/dto/create-payment-intent.dto.ts` | orders: 261-263, 356-360; payments: 53-55, 95-115, 153-186; DTO: 17-20 | Client-controlled item prices and payment amount are trusted. A successful Stripe intent can mark an order as processing without verifying its charged amount or currency against the persisted order total. | 10/10 |
| 2 | 🟡 MEDIUM | `src/modules/orders/dto/create-order.dto.ts`; `src/modules/orders/orders.service.ts` | DTO: 20-23; service: 247-258, 373-384 | Order quantity has no positive/integer constraint. Negative quantities can pass the stock check and increase inventory when subtracted during the stock update. | 9/10 |
| 3 | 🟡 MEDIUM | `src/modules/payments/payments.service.ts`; `src/modules/orders/orders.service.ts` | payments: 79-85, 183-186; orders: 198-220 | Payment creation and confirmation do not consistently require a pending order. A cancelled order may be paid and returned to processing after its inventory has been restored. | 9/10 |

## Recommended fixes

1. Load product prices from the database, calculate and persist the order total server-side, derive payment amount/currency from that order, and verify Stripe's succeeded intent amount and currency before changing order state.
2. Validate quantities as positive integers in the DTO and enforce the constraint in the service before creating an order or changing inventory.
3. Reject payment-intent creation for non-pending orders and atomically require a pending order when confirming payment. Keep payment, order, and inventory transitions consistent.
