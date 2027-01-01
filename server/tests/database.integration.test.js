
import {
  describe,
  it,
  before,
  after,
  beforeEach,
  afterEach,
} from "node:test";
import assert from "node:assert/strict";
import pg from "pg";

const { Pool } = pg;

const pool = new Pool({
  connectionString:
    process.env.TEST_DATABASE_URL ||
    "postgresql://splitgraph:splitgraph_dev@localhost:5432/splitgraph_test",
});

let client;
let userA;
let userB;
let outsider;
let groupId;

before(async () => {
  const result = await pool.query("SELECT current_database() AS name");

  if (result.rows[0].name !== "splitgraph_test") {
    throw new Error(
      `Tests must run against splitgraph_test, not ${result.rows[0].name}`
    );
  }
});

beforeEach(async () => {
  client = await pool.connect();
  await client.query("BEGIN");

  const users = await client.query(
    `INSERT INTO users (name, email, password_hash)
     VALUES
       ('Test User A', $1, 'test-hash'),
       ('Test User B', $2, 'test-hash'),
       ('Test Outsider', $3, 'test-hash')
     RETURNING id, email`,
    [
      `test-a-${crypto.randomUUID()}@example.com`,
      `test-b-${crypto.randomUUID()}@example.com`,
      `test-outsider-${crypto.randomUUID()}@example.com`,
    ]
  );

  userA = users.rows[0].id;
  userB = users.rows[1].id;
  outsider = users.rows[2].id;

  const group = await client.query(
    `INSERT INTO groups (name, created_by, base_currency)
     VALUES ('Integration Test Group', $1, 'INR')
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
});

afterEach(async () => {
  if (client) {
    await client.query("ROLLBACK");
    client.release();
    client = null;
  }
});

after(async () => {
  await pool.end();
});

const insertExpense = async ({
  paidBy = userA,
  amount = 10000,
  category = "Food",
} = {}) => {
  return client.query(
    `INSERT INTO expenses (
       group_id,
       paid_by,
       description,
       amount_minor,
       currency,
       category,
       fx_base_currency,
       fx_rate,
       fx_rate_source,
       fx_provider,
       fx_rate_date,
       fx_snapshot_at,
       fx_status,
       base_amount_minor
     )
     VALUES (
       $1, $2, 'Test Expense', $3, 'INR', $4,
       'INR', 1, 'same_currency', 'identity',
       CURRENT_DATE, NOW(), 'same_currency', $3
     )
     RETURNING id`,
    [groupId, paidBy, amount, category]
  );
};

describe("Database integration tests", () => {
  it("creates a valid expense", async () => {
    const result = await insertExpense();

    assert.ok(result.rows[0].id);
  });

  it("rejects an expense with a zero amount", async () => {
    await assert.rejects(
      () => insertExpense({ amount: 0 }),
      /check constraint/i
    );
  });

  it("rejects an invalid expense category", async () => {
    await assert.rejects(
      () => insertExpense({ category: "InvalidCategory" }),
      /check constraint/i
    );
  });

  it("rejects an expense paid by a non-member", async () => {
    await assert.rejects(
      () => insertExpense({ paidBy: outsider }),
      /foreign key constraint/i
    );
  });

  it("prevents duplicate participants in an expense split", async () => {
    const expense = await insertExpense();

    await client.query(
      `INSERT INTO expense_splits (
         expense_id,
         group_id,
         user_id,
         amount_minor,
         base_amount_minor
       )
       VALUES ($1, $2, $3, 5000, 5000)`,
      [expense.rows[0].id, groupId, userA]
    );

    await assert.rejects(
      () =>
        client.query(
          `INSERT INTO expense_splits (
             expense_id,
             group_id,
             user_id,
             amount_minor,
             base_amount_minor
           )
           VALUES ($1, $2, $3, 5000, 5000)`,
          [expense.rows[0].id, groupId, userA]
        ),
      /unique constraint/i
    );
  });
});
