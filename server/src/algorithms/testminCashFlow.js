
import assert from "node:assert/strict";
import { calculateMinimumCashFlow } from "./minCashFlow.js";

const balances = [
  {
    user_id: "raaj-id",
    name: "Raaj",
    currency: "INR",
    net_balance_minor: "20000",
  },
  {
    user_id: "friend-a-id",
    name: "Friend A",
    currency: "INR",
    net_balance_minor: "50000",
  },
  {
    user_id: "friend-b-id",
    name: "Friend B",
    currency: "INR",
    net_balance_minor: "-70000",
  },
];

const transfers = calculateMinimumCashFlow(balances);

console.log("Generated settlement plan:");
console.log(JSON.stringify(transfers, null, 2));

// We expect exactly two payments.
assert.equal(transfers.length, 2);

// Verify that the total transferred is 70000 paise.
const totalTransferred = transfers.reduce(
  (total, transfer) =>
    total + BigInt(transfer.amount_minor),
  0n
);

assert.equal(totalTransferred, 70000n);

// Verify that Friend B pays both creditors.
assert.ok(
  transfers.every(
    (transfer) => transfer.from_user_id === "friend-b-id"
  )
);

// Verify the payment amounts.
const paymentAmounts = transfers
  .map((transfer) => BigInt(transfer.amount_minor))
  .sort((a, b) => (a > b ? -1 : a < b ? 1 : 0));

assert.deepEqual(paymentAmounts, [50000n, 20000n]);

console.log("\nAll algorithm tests passed!");
