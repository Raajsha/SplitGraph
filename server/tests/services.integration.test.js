
import {
  describe,
  it,
  before,
  after,
  beforeEach,
  afterEach,
} from "node:test";
import assert from "node:assert/strict";

// Point the application database connection to the test database
// before importing any application services.
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ||
  "postgresql://splitgraph:splitgraph_dev@localhost:5432/splitgraph_test";

const { default: pool } = await import("../src/config/db.js");

const {
  createExpense,
  getExpenseDetails,
  updateExpense,
  deleteExpense,
} = await import("../src/services/expenseService.js");

const {
  createSettlement,
} = await import("../src/services/settlementService.js");

let userA;
let userB;
let outsider;
let groupId;

before(async () => {
  const result = await pool.query(
    "SELECT current_database() AS name"
  );

  if (result.rows[0].name !== "splitgraph_test") {
    throw new Error(
      `Tests must run against splitgraph_test, not ${result.rows[0].name}`
    );
  }
});

beforeEach(async () => {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const users = await client.query(
      `INSERT INTO users (name, email, password_hash)
       VALUES
         ('Service User A', $1, 'test-hash'),
         ('Service User B', $2, 'test-hash'),
         ('Service Outsider', $3, 'test-hash')
       RETURNING id`,
      [
        `service-a-${crypto.randomUUID()}@example.com`,
        `service-b-${crypto.randomUUID()}@example.com`,
        `service-outsider-${crypto.randomUUID()}@example.com`,
      ]
    );

    userA = users.rows[0].id;
    userB = users.rows[1].id;
    outsider = users.rows[2].id;

    const group = await client.query(
      `INSERT INTO groups (name, created_by, base_currency)
       VALUES ('Service Test Group', $1, 'INR')
       RETURNING id`,
      [userA]
    );

    groupId = group.rows[0].id;

    await client.query(
      `INSERT INTO group_members (group_id, user_id, role)
       VALUES
         ($1, $2, 'admin'),
         ($1, $3, 'member')`,
      [groupId, userA, userB]
    );

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
});

afterEach(async () => {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    await client.query(
      "DELETE FROM settlements WHERE group_id = $1",
      [groupId]
    );

    await client.query(
      "DELETE FROM expense_splits WHERE group_id = $1",
      [groupId]
    );

    await client.query(
      "DELETE FROM expenses WHERE group_id = $1",
      [groupId]
    );

    await client.query(
      "DELETE FROM group_members WHERE group_id = $1",
      [groupId]
    );

    await client.query(
      "DELETE FROM groups WHERE id = $1",
      [groupId]
    );

    await client.query(
      "DELETE FROM users WHERE id = ANY($1::UUID[])",
      [[userA, userB, outsider]]
    );

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
});

after(async () => {
  await pool.end();
});

const createTestExpense = () =>
  createExpense(groupId, userA, {
    description: "Dinner",
    amountMinor: "10000",
    currency: "INR",
    paidBy: userA,
    splitType: "equal",
    participantIds: [userA, userB],
    category: "Food",
  });

describe("Expense service integration tests", () => {
  it("creates an expense with correctly calculated splits", async () => {
    const expense = await createTestExpense();

    assert.equal(expense.amount_minor, "10000");
    assert.equal(expense.base_amount_minor, "10000");
    assert.equal(expense.splits.length, 2);

    const splitTotal = expense.splits.reduce(
      (total, split) => total + BigInt(split.amount_minor),
      0n
    );

    assert.equal(splitTotal, 10000n);
  });

  it("rejects expense splits that do not equal the total", async () => {
    await assert.rejects(
      () =>
        createExpense(groupId, userA, {
          description: "Invalid Expense",
          amountMinor: "10000",
          currency: "INR",
          paidBy: userA,
          splitType: "unequal",
          splits: [
            { userId: userA, amountMinor: "6000" },
            { userId: userB, amountMinor: "3000" },
          ],
          category: "Food",
        }),
      /split amounts must add up/i
    );
  });

  it("rejects an expense containing a non-member participant", async () => {
    await assert.rejects(
      () =>
        createExpense(groupId, userA, {
          description: "Invalid Participant",
          amountMinor: "10000",
          currency: "INR",
          paidBy: userA,
          splitType: "equal",
          participantIds: [userA, outsider],
          category: "Food",
        }),
      /must belong to this group/i
    );
  });

  it("updates an expense without changing its original FX snapshot", async () => {
    const expense = await createTestExpense();

    const before = await pool.query(
      `SELECT fx_rate, fx_rate_source, fx_snapshot_at
       FROM expenses
       WHERE id = $1`,
      [expense.id]
    );

    await updateExpense(
      groupId,
      expense.id,
      userA,
      { description: "Updated Dinner" }
    );

    const after = await pool.query(
      `SELECT fx_rate, fx_rate_source, fx_snapshot_at, description
       FROM expenses
       WHERE id = $1`,
      [expense.id]
    );

    assert.equal(after.rows[0].description, "Updated Dinner");
    assert.equal(after.rows[0].fx_rate, before.rows[0].fx_rate);
    assert.equal(
      after.rows[0].fx_rate_source,
      before.rows[0].fx_rate_source
    );
    assert.equal(
      after.rows[0].fx_snapshot_at.getTime(),
      before.rows[0].fx_snapshot_at.getTime()
    );
  });

  it("deletes an expense and its associated splits", async () => {
    const expense = await createTestExpense();

    await deleteExpense(groupId, expense.id, userA);

    const expenseResult = await pool.query(
      "SELECT id FROM expenses WHERE id = $1",
      [expense.id]
    );

    const splitResult = await pool.query(
      "SELECT id FROM expense_splits WHERE expense_id = $1",
      [expense.id]
    );

    assert.equal(expenseResult.rowCount, 0);
    assert.equal(splitResult.rowCount, 0);
  });

  it("retrieves expense details with the correct participants", async () => {
    const expense = await createTestExpense();

    const details = await getExpenseDetails(
      groupId,
      expense.id,
      userA
    );

    assert.equal(details.description, "Dinner");
    assert.equal(details.splits.length, 2);

    const participantIds = details.splits.map(
      (split) => split.user_id
    );

    assert.ok(participantIds.includes(userA));
    assert.ok(participantIds.includes(userB));
  });
});

describe("Settlement service integration tests", () => {
  it("records a valid partial settlement in the group base currency", async () => {
    await createTestExpense();

    const settlement = await createSettlement(
      groupId,
      userA,
      {
        fromUserId: userB,
        toUserId: userA,
        amountMinor: "2500",
        currency: "INR",
      }
    );

    assert.equal(settlement.amount_minor, "2500");
    assert.equal(settlement.base_amount_minor, "2500");
    assert.equal(settlement.currency.trim(), "INR");
    assert.equal(settlement.fx_status, "same_currency");
  });

  it("rejects a settlement exceeding the outstanding balance", async () => {
    await createTestExpense();

    await assert.rejects(
      () =>
        createSettlement(groupId, userA, {
          fromUserId: userB,
          toUserId: userA,
          amountMinor: "6000",
          currency: "INR",
        }),
      /exceeds an outstanding balance/i
    );
  });
});