# Spec: Discount codes

Customers can apply a discount code when placing an order. The discount is
applied to the order total during fulfillment.

## Data model

- `orders.discount_code TEXT` — the applied code, `NULL` when none.
- `orders.discount_percent INTEGER` — percentage off, `NULL` when none.

## Valid codes

| Code | Discount |
|---|---|
| `SAVE10` | 10% |
| `SAVE25` | 25% |

Codes are case-insensitive on input and stored uppercase.

## API behavior

- `POST /api/orders` accepts an optional `discountCode` string.
- An unknown code is rejected with `422` and no order is created.
- A valid code is stored on the order and passed to the fulfillment job.

## Fulfillment behavior

- The worker computes the subtotal (`Σ priceCents × qty`), applies the
  order's discount percentage, rounds to the nearest cent, and stores the
  result in `total_cents`.

## UI behavior

- The order form has an optional "Discount code" field.
- Orders with a discount show a `CODE −N%` chip in the order list.

## Acceptance criteria

1. An order of $30.00 with `SAVE10` ends `processed` with total **$27.00**.
2. An order of $30.00 with `SAVE25` ends `processed` with total **$22.50**.
3. An unknown code (e.g. `BOGUS`) is rejected with a visible error and no
   order appears in the list.
4. An order without a code is unaffected (full subtotal).
