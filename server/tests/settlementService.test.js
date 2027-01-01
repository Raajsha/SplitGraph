import { describe, test } from "node:test";
import assert from "node:assert/strict";

import { calculateSettlementPlan } from "../src/services/settlementService.js";

describe("Settlement calculation", () => {
  test("returns an empty plan when everyone is settled", () => {
    const balances = [
      {
        user_id: "A",
        name: "Alice",
        currency: "INR",
        net_balance_minor: "0",
      },
      {
        user_id: "B",
        name: "Bob",
        currency: "INR",
        net_balance_minor: "0",
      },
    ];

    const plan = calculateSettlementPlan(balances);

    assert.deepEqual(plan, []);
  });

  test("settles a single debtor with a single creditor", () => {
    const balances = [
      {
        user_id: "A",
        name: "Alice",
        currency: "INR",
        net_balance_minor: "-50000",
      },
      {
        user_id: "B",
        name: "Bob",
        currency: "INR",
        net_balance_minor: "50000",
      },
    ];

    const plan = calculateSettlementPlan(balances);

    assert.equal(plan.length, 1);
    assert.equal(plan[0].from_user_id, "A");
    assert.equal(plan[0].to_user_id, "B");
    assert.equal(plan[0].amount_minor, "50000");
    assert.equal(plan[0].currency, "INR");
  });

  test("splits one debtor's payment across multiple creditors", () => {
    const balances = [
      {
        user_id: "A",
        name: "Alice",
        currency: "INR",
        net_balance_minor: "-500",
      },
      {
        user_id: "B",
        name: "Bob",
        currency: "INR",
        net_balance_minor: "300",
      },
      {
        user_id: "C",
        name: "Charlie",
        currency: "INR",
        net_balance_minor: "200",
      },
    ];

    const plan = calculateSettlementPlan(balances);

    assert.equal(plan.length, 2);

    assert.deepEqual(
      plan.map((payment) => ({
        from: payment.from_user_id,
        to: payment.to_user_id,
        amount: payment.amount_minor,
      })),
      [
        { from: "A", to: "B", amount: "300" },
        { from: "A", to: "C", amount: "200" },
      ]
    );
  });

  test("handles multiple debtors and creditors", () => {
    const balances = [
      {
        user_id: "A",
        name: "Alice",
        currency: "INR",
        net_balance_minor: "-400",
      },
      {
        user_id: "B",
        name: "Bob",
        currency: "INR",
        net_balance_minor: "-600",
      },
      {
        user_id: "C",
        name: "Charlie",
        currency: "INR",
        net_balance_minor: "700",
      },
      {
        user_id: "D",
        name: "David",
        currency: "INR",
        net_balance_minor: "300",
      },
    ];

    const plan = calculateSettlementPlan(balances);

    assert.deepEqual(
      plan.map((payment) => ({
        from: payment.from_user_id,
        to: payment.to_user_id,
        amount: payment.amount_minor,
      })),
      [
        { from: "A", to: "C", amount: "400" },
        { from: "B", to: "C", amount: "300" },
        { from: "B", to: "D", amount: "300" },
      ]
    );
  });

  test("preserves the total amount owed and received", () => {
    const balances = [
      {
        user_id: "A",
        name: "Alice",
        currency: "INR",
        net_balance_minor: "-750",
      },
      {
        user_id: "B",
        name: "Bob",
        currency: "INR",
        net_balance_minor: "-250",
      },
      {
        user_id: "C",
        name: "Charlie",
        currency: "INR",
        net_balance_minor: "600",
      },
      {
        user_id: "D",
        name: "David",
        currency: "INR",
        net_balance_minor: "400",
      },
    ];

    const plan = calculateSettlementPlan(balances);

    const outgoing = new Map();
    const incoming = new Map();

    for (const payment of plan) {
      const amount = BigInt(payment.amount_minor);

      outgoing.set(
        payment.from_user_id,
        (outgoing.get(payment.from_user_id) || 0n) + amount
      );

      incoming.set(
        payment.to_user_id,
        (incoming.get(payment.to_user_id) || 0n) + amount
      );
    }

    assert.equal(outgoing.get("A"), 750n);
    assert.equal(outgoing.get("B"), 250n);
    assert.equal(incoming.get("C"), 600n);
    assert.equal(incoming.get("D"), 400n);
  });

  test("handles different currency groups independently", () => {
    const balances = [
      {
        user_id: "A",
        name: "Alice",
        currency: "INR",
        net_balance_minor: "-500",
      },
      {
        user_id: "B",
        name: "Bob",
        currency: "INR",
        net_balance_minor: "500",
      },
      {
        user_id: "C",
        name: "Charlie",
        currency: "USD",
        net_balance_minor: "-200",
      },
      {
        user_id: "D",
        name: "David",
        currency: "USD",
        net_balance_minor: "200",
      },
    ];

    const plan = calculateSettlementPlan(balances);

    assert.equal(plan.length, 2);
    assert.deepEqual(
      plan.map((payment) => payment.currency),
      ["INR", "USD"]
    );
  });
});
