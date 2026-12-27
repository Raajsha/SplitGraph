import pool from "../config/db.js";

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

// Get the net balance of every group member, separately for each currency.
// Positive balance means the member is owed money.
// Negative balance means the member owes money.
const getBalancesWithClient = async (
  client,
  groupId,
  baseCurrency
) => {
  const result = await client.query(
    `WITH currencies AS (
       SELECT currency
       FROM expenses
       WHERE group_id = $1

       UNION

       SELECT currency
       FROM settlements
       WHERE group_id = $1

       UNION

       SELECT $2::CHAR(3)
       WHERE NOT EXISTS (
         SELECT 1
         FROM expenses
         WHERE group_id = $1

         UNION ALL

         SELECT 1
         FROM settlements
         WHERE group_id = $1
       )
     ),

     paid AS (
       SELECT
         paid_by AS user_id,
         currency,
         SUM(amount_minor)::BIGINT AS amount_minor
       FROM expenses
       WHERE group_id = $1
       GROUP BY paid_by, currency
     ),

     owed AS (
       SELECT
         es.user_id,
         e.currency,
         SUM(es.amount_minor)::BIGINT AS amount_minor
       FROM expense_splits es
       INNER JOIN expenses e
         ON e.id = es.expense_id
       WHERE e.group_id = $1
       GROUP BY es.user_id, e.currency
     ),

     sent AS (
       SELECT
         from_user_id AS user_id,
         currency,
         SUM(amount_minor)::BIGINT AS amount_minor
       FROM settlements
       WHERE group_id = $1
       GROUP BY from_user_id, currency
     ),

     received AS (
       SELECT
         to_user_id AS user_id,
         currency,
         SUM(amount_minor)::BIGINT AS amount_minor
       FROM settlements
       WHERE group_id = $1
       GROUP BY to_user_id, currency
     )

     SELECT
       gm.user_id,
       u.name,
       c.currency,
       (
         COALESCE(p.amount_minor, 0)
         - COALESCE(o.amount_minor, 0)
         + COALESCE(s.amount_minor, 0)
         - COALESCE(r.amount_minor, 0)
       )::TEXT AS net_balance_minor

     FROM group_members gm

     INNER JOIN users u
       ON u.id = gm.user_id

     CROSS JOIN currencies c

     LEFT JOIN paid p
       ON p.user_id = gm.user_id
       AND p.currency = c.currency

     LEFT JOIN owed o
       ON o.user_id = gm.user_id
       AND o.currency = c.currency

     LEFT JOIN sent s
       ON s.user_id = gm.user_id
       AND s.currency = c.currency

     LEFT JOIN received r
       ON r.user_id = gm.user_id
       AND r.currency = c.currency

     WHERE gm.group_id = $1

     ORDER BY u.name ASC, c.currency ASC`,
    [groupId, baseCurrency]
  );

  return result.rows;
};

// Verify that a user belongs to the group and retrieve its base currency.
const getGroupMembership = async (
  client,
  groupId,
  userId
) => {
  const result = await client.query(
    `SELECT g.base_currency
     FROM groups g
     INNER JOIN group_members gm
       ON gm.group_id = g.id
     WHERE g.id = $1
       AND gm.user_id = $2
       AND gm.left_at IS NULL`,
    [groupId, userId]
  );

  if (result.rows.length === 0) {
    throw createError("Group not found", 404);
  }

  return result.rows[0].base_currency;
};

// Calculate suggested payments using a greedy debt-settlement algorithm.
const calculateSettlementPlan = (balances) => {
  const balancesByCurrency = new Map();

  for (const balance of balances) {
    const currency = balance.currency.trim();

    if (!balancesByCurrency.has(currency)) {
      balancesByCurrency.set(currency, {
        debtors: [],
        creditors: [],
      });
    }

    const group = balancesByCurrency.get(currency);
    const amount = BigInt(balance.net_balance_minor);

    if (amount < 0n) {
      group.debtors.push({
        userId: balance.user_id,
        name: balance.name,
        remaining: -amount,
      });
    } else if (amount > 0n) {
      group.creditors.push({
        userId: balance.user_id,
        name: balance.name,
        remaining: amount,
      });
    }
  }

  const plan = [];

  for (const [currency, group] of balancesByCurrency) {
    const { debtors, creditors } = group;

    let debtorIndex = 0;
    let creditorIndex = 0;

    while (
      debtorIndex < debtors.length &&
      creditorIndex < creditors.length
    ) {
      const debtor = debtors[debtorIndex];
      const creditor = creditors[creditorIndex];

      const amount =
        debtor.remaining < creditor.remaining
          ? debtor.remaining
          : creditor.remaining;

      plan.push({
        from_user_id: debtor.userId,
        from_name: debtor.name,
        to_user_id: creditor.userId,
        to_name: creditor.name,
        amount_minor: amount.toString(),
        currency,
      });

      debtor.remaining -= amount;
      creditor.remaining -= amount;

      if (debtor.remaining === 0n) {
        debtorIndex++;
      }

      if (creditor.remaining === 0n) {
        creditorIndex++;
      }
    }
  }

  return plan;
};

// Get the suggested settlement plan for a group.
export const getSettlementPlan = async (
  groupId,
  userId
) => {
  const baseCurrencyResult = await pool.query(
    `SELECT g.base_currency
     FROM groups g
     INNER JOIN group_members gm
       ON gm.group_id = g.id
     WHERE g.id = $1
       AND gm.user_id = $2
       AND gm.left_at IS NULL`,
    [groupId, userId]
  );

  if (baseCurrencyResult.rows.length === 0) {
    throw createError("Group not found", 404);
  }

  const balances = await getBalancesWithClient(
    pool,
    groupId,
    baseCurrencyResult.rows[0].base_currency
  );

  return calculateSettlementPlan(balances);
};

// Get the settlement history of a group.
export const getGroupSettlements = async (
  groupId,
  userId
) => {
  const membershipResult = await pool.query(
    `SELECT 1
     FROM group_members
     WHERE group_id = $1
       AND user_id = $2
       AND left_at IS NULL`,
    [groupId, userId]
  );

  if (membershipResult.rows.length === 0) {
    throw createError("Group not found", 404);
  }

  const result = await pool.query(
    `SELECT
       s.id,
       s.group_id,
       s.from_user_id,
       payer.name AS from_name,
       s.to_user_id,
       receiver.name AS to_name,
       s.amount_minor::TEXT AS amount_minor,
       s.currency,
       s.created_by,
       recorder.name AS created_by_name,
       s.settled_at

     FROM settlements s

     INNER JOIN users payer
       ON payer.id = s.from_user_id

     INNER JOIN users receiver
       ON receiver.id = s.to_user_id

     INNER JOIN users recorder
       ON recorder.id = s.created_by

     WHERE s.group_id = $1

     ORDER BY s.settled_at DESC`,
    [groupId]
  );

  return result.rows;
};

// Record a completed payment between two group members.
export const createSettlement = async (
  groupId,
  createdBy,
  settlementData
) => {
  const {
    fromUserId,
    toUserId,
    amountMinor,
    currency,
  } = settlementData;

  if (fromUserId === toUserId) {
    throw createError(
      "The payer and receiver must be different members",
      400
    );
  }

  if (
    !/^[A-Z]{3}$/.test(currency)
  ) {
    throw createError("Invalid currency", 400);
  }

  let amount;

  try {
    amount = BigInt(amountMinor);
  } catch {
    throw createError("Invalid settlement amount", 400);
  }

  if (amount <= 0n) {
    throw createError(
      "Settlement amount must be greater than zero",
      400
    );
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Serialize settlement submissions for this group.
    const groupResult = await client.query(
      `SELECT id
       FROM groups
       WHERE id = $1
       FOR UPDATE`,
      [groupId]
    );

    if (groupResult.rows.length === 0) {
      throw createError("Group not found", 404);
    }

    // The person recording the payment must be a group member.
    const baseCurrency = await getGroupMembership(
      client,
      groupId,
      createdBy
    );

    // Verify that both the payer and receiver are group members.
    const membersResult = await client.query(
      `SELECT user_id
       FROM group_members
       WHERE group_id = $1
         AND user_id = ANY($2::UUID[])
       FOR SHARE`,
      [groupId, [fromUserId, toUserId]]
    );

    if (membersResult.rowCount !== 2) {
      throw createError(
        "The payer and receiver must belong to this group",
        400
      );
    }

    // Recalculate balances inside the transaction.
    const balances = await getBalancesWithClient(
      client,
      groupId,
      baseCurrency
    );

    const payerBalance = balances.find(
      (balance) =>
        balance.user_id === fromUserId &&
        balance.currency.trim() === currency
    );

    const receiverBalance = balances.find(
      (balance) =>
        balance.user_id === toUserId &&
        balance.currency.trim() === currency
    );

    if (
      !payerBalance ||
      !receiverBalance
    ) {
      throw createError(
        "No outstanding balance exists for this currency",
        400
      );
    }

    const payerOwes = -BigInt(
      payerBalance.net_balance_minor
    );

    const receiverIsOwed = BigInt(
      receiverBalance.net_balance_minor
    );

    if (payerOwes <= 0n) {
      throw createError(
        "The selected payer does not currently owe money",
        400
      );
    }

    if (receiverIsOwed <= 0n) {
      throw createError(
        "The selected receiver is not currently owed money",
        400
      );
    }

    if (
      amount > payerOwes ||
      amount > receiverIsOwed
    ) {
      throw createError(
        "The settlement amount exceeds an outstanding balance",
        400
      );
    }

    // Record the completed payment.
    const settlementResult = await client.query(
      `INSERT INTO settlements (
         group_id,
         from_user_id,
         to_user_id,
         amount_minor,
         currency,
         created_by
       )
       VALUES ($1, $2, $3, $4, $5, $6)

       RETURNING
         id,
         group_id,
         from_user_id,
         to_user_id,
         amount_minor::TEXT AS amount_minor,
         currency,
         created_by,
         settled_at`,
      [
        groupId,
        fromUserId,
        toUserId,
        amount.toString(),
        currency,
        createdBy,
      ]
    );

    await client.query("COMMIT");

    return settlementResult.rows[0];
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};