import pool from "../config/db.js";

import {
  resolveFxRate,
  convertSplitsPreservingTotal,
} from "./fxService.js";

const createError = (message, statusCode, code) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  if (code) error.code = code;
  return error;
};

// Calculate equal splits without losing any minor currency units.
const calculateEqualSplits = (totalAmount, participantIds) => {
  const total = BigInt(totalAmount);
  const count = BigInt(participantIds.length);
  const baseAmount = total / count;
  const remainder = total % count;

  return participantIds.map((userId, index) => ({
    userId,
    amountMinor: (
      baseAmount + (BigInt(index) < remainder ? 1n : 0n)
    ).toString(),
  }));
};

const validateSplits = (splits, amountMinor) => {
  const total = splits.reduce(
    (sum, split) => sum + BigInt(split.amountMinor),
    0n
  );

  if (total !== BigInt(amountMinor)) {
    throw createError(
      "The split amounts must add up to the expense total",
      400
    );
  }

  const participantIds = splits.map((split) => split.userId);

  if (new Set(participantIds).size !== participantIds.length) {
    throw createError(
      "A participant cannot appear more than once",
      400
    );
  }
};

// Create an expense and its splits with a permanent FX snapshot.
export const createExpense = async (
  groupId,
  userId,
  expenseData
) => {
  const {
    description,
    amountMinor,
    currency,
    paidBy,
    splitType,
    category,
    manualFxRate,
  } = expenseData;

  const normalizedCurrency = currency.toUpperCase();

  let splits =
    splitType === "equal"
      ? calculateEqualSplits(amountMinor, expenseData.participantIds)
      : expenseData.splits.map((split) => ({
          userId: split.userId,
          amountMinor: String(split.amountMinor),
        }));

  validateSplits(splits, amountMinor);

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Serialize financial changes within this group.
    const groupResult = await client.query(
      `SELECT base_currency
       FROM groups
       WHERE id = $1
       FOR UPDATE`,
      [groupId]
    );

    if (groupResult.rowCount === 0) {
      throw createError("Group not found", 404);
    }

    const baseCurrency = groupResult.rows[0].base_currency.trim();

    // Verify that the payer and all participants are active members.
    const requiredUserIds = [
      ...new Set([userId, paidBy, ...splits.map((split) => split.userId)]),
    ];

    const membersResult = await client.query(
      `SELECT user_id
       FROM group_members
       WHERE group_id = $1
         AND user_id = ANY($2::UUID[])
         AND left_at IS NULL
       FOR SHARE`,
      [groupId, requiredUserIds]
    );

    if (membersResult.rowCount !== requiredUserIds.length) {
      throw createError(
        "The payer and all participants must belong to this group",
        400
      );
    }

    // Resolve the rate before inserting any financial records.
    const fx = await resolveFxRate(
      client,
      normalizedCurrency,
      baseCurrency,
      manualFxRate
    );

    const converted = convertSplitsPreservingTotal(
      amountMinor,
      splits,
      fx.rate,
      normalizedCurrency,
      baseCurrency
    );

    const expenseResult = await client.query(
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
         $1, $2, $3, $4, $5, $6,
         $7, $8, $9, $10, $11, NOW(), $12, $13
       )
       RETURNING *`,
      [
        groupId,
        paidBy,
        description.trim(),
        String(amountMinor),
        normalizedCurrency,
        category,
        baseCurrency,
        fx.rate,
        fx.source,
        fx.provider,
        fx.rateDate,
        fx.source,
        converted.totalBaseAmountMinor.toString(),
      ]
    );

    const expense = expenseResult.rows[0];

    for (const split of converted.splits) {
      await client.query(
        `INSERT INTO expense_splits (
           expense_id,
           group_id,
           user_id,
           amount_minor,
           base_amount_minor
         )
         VALUES ($1, $2, $3, $4, $5)`,
        [
          expense.id,
          groupId,
          split.userId,
          String(split.amountMinor),
          split.baseAmountMinor.toString(),
        ]
      );
    }

    await client.query("COMMIT");

    return {
      ...expense,
      amount_minor: String(expense.amount_minor),
      base_amount_minor: String(expense.base_amount_minor),
      splits: converted.splits.map((split) => ({
        user_id: split.userId,
        amount_minor: String(split.amountMinor),
        base_amount_minor: split.baseAmountMinor.toString(),
      })),
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

// Get all expenses in a group.
export const getGroupExpenses = async (groupId, userId) => {
  const membership = await pool.query(
    `SELECT 1
     FROM group_members
     WHERE group_id = $1
       AND user_id = $2
       AND left_at IS NULL`,
    [groupId, userId]
  );

  if (membership.rowCount === 0) {
    throw createError("Group not found", 404);
  }

  const result = await pool.query(
    `SELECT
       e.id,
       e.description,
       e.amount_minor::TEXT AS amount_minor,
       e.currency,
       e.base_amount_minor::TEXT AS base_amount_minor,
       e.fx_base_currency,
       e.fx_rate::TEXT AS fx_rate,
       e.fx_rate_source,
       e.fx_rate_date,
       e.fx_snapshot_at,
       e.fx_status,
       e.expense_date,
       e.created_at,
       e.paid_by,
       e.category,
       u.name AS payer_name,
       COUNT(es.id)::INTEGER AS split_count
     FROM expenses e
     INNER JOIN users u ON u.id = e.paid_by
     LEFT JOIN expense_splits es ON es.expense_id = e.id
     WHERE e.group_id = $1
     GROUP BY e.id, u.name
     ORDER BY e.expense_date DESC`,
    [groupId]
  );

  return result.rows;
};

// Get one expense with all its splits.
export const getExpenseDetails = async (
  groupId,
  expenseId,
  userId
) => {
  const membership = await pool.query(
    `SELECT 1
     FROM group_members
     WHERE group_id = $1
       AND user_id = $2
       AND left_at IS NULL`,
    [groupId, userId]
  );

  if (membership.rowCount === 0) {
    throw createError("Group not found", 404);
  }

  const expenseResult = await pool.query(
    `SELECT
       e.id,
       e.group_id,
       e.description,
       e.amount_minor::TEXT AS amount_minor,
       e.currency,
       e.base_amount_minor::TEXT AS base_amount_minor,
       e.fx_base_currency,
       e.fx_rate::TEXT AS fx_rate,
       e.fx_rate_source,
       e.fx_provider,
       e.fx_rate_date,
       e.fx_snapshot_at,
       e.fx_status,
       e.expense_date,
       e.created_at,
       e.paid_by,
       e.category,
       u.name AS payer_name
     FROM expenses e
     INNER JOIN users u ON u.id = e.paid_by
     WHERE e.id = $1
       AND e.group_id = $2`,
    [expenseId, groupId]
  );

  if (expenseResult.rowCount === 0) {
    throw createError("Expense not found", 404);
  }

  const splitsResult = await pool.query(
    `SELECT
       es.user_id,
       u.name,
       es.amount_minor::TEXT AS amount_minor,
       es.base_amount_minor::TEXT AS base_amount_minor
     FROM expense_splits es
     INNER JOIN users u ON u.id = es.user_id
     WHERE es.expense_id = $1
     ORDER BY u.name ASC`,
    [expenseId]
  );

  return {
    ...expenseResult.rows[0],
    splits: splitsResult.rows,
  };
};

// Update an expense while preserving its original FX snapshot unless
// the source currency changes.
export const updateExpense = async (
  groupId,
  expenseId,
  userId,
  changes
) => {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const groupResult = await client.query(
      `SELECT base_currency
       FROM groups
       WHERE id = $1
       FOR UPDATE`,
      [groupId]
    );

    if (groupResult.rowCount === 0) {
      throw createError("Group not found", 404);
    }

    const baseCurrency = groupResult.rows[0].base_currency.trim();

    const membershipResult = await client.query(
      `SELECT 1
       FROM group_members
       WHERE group_id = $1
         AND user_id = $2
         AND left_at IS NULL
       FOR SHARE`,
      [groupId, userId]
    );

    if (membershipResult.rowCount === 0) {
      throw createError("You are not a member of this group", 403);
    }

    const expenseResult = await client.query(
      `SELECT
         id,
         description,
         amount_minor,
         currency,
         paid_by,
         category,
         fx_base_currency,
         fx_rate::TEXT AS fx_rate,
         fx_rate_source,
         fx_provider,
         fx_rate_date,
         fx_snapshot_at,
         fx_status,
         base_amount_minor
       FROM expenses
       WHERE id = $1
         AND group_id = $2
       FOR UPDATE`,
      [expenseId, groupId]
    );

    if (expenseResult.rowCount === 0) {
      throw createError("Expense not found", 404);
    }

    const existingExpense = expenseResult.rows[0];

    const existingSplitsResult = await client.query(
      `SELECT user_id, amount_minor::TEXT AS amount_minor
       FROM expense_splits
       WHERE expense_id = $1
       ORDER BY user_id`,
      [expenseId]
    );

    const existingSplits = existingSplitsResult.rows.map((split) => ({
      userId: split.user_id,
      amountMinor: split.amount_minor,
    }));

    const description =
      changes.description ?? existingExpense.description;

    const amountMinor =
      String(changes.amountMinor ?? existingExpense.amount_minor);

    const currency = (
      changes.currency ?? existingExpense.currency
    ).toUpperCase();

    const paidBy = changes.paidBy ?? existingExpense.paid_by;
    const category = changes.category ?? existingExpense.category;

    let updatedSplits = existingSplits;

    if (changes.participantIds) {
      updatedSplits = calculateEqualSplits(
        amountMinor,
        changes.participantIds
      );
    } else if (changes.splits) {
      updatedSplits = changes.splits.map((split) => ({
        userId: split.userId,
        amountMinor: String(split.amountMinor),
      }));
    }

    validateSplits(updatedSplits, amountMinor);

    const participantIds = updatedSplits.map((split) => split.userId);
    const requiredUserIds = [...new Set([paidBy, ...participantIds])];

    const membersResult = await client.query(
      `SELECT user_id
       FROM group_members
       WHERE group_id = $1
         AND user_id = ANY($2::UUID[])
         AND left_at IS NULL
       FOR SHARE`,
      [groupId, requiredUserIds]
    );

    if (membersResult.rowCount !== requiredUserIds.length) {
      throw createError(
        "The payer and all participants must belong to this group",
        400
      );
    }

    const currencyChanged =
      currency !== existingExpense.currency.trim();

    let fx;

    if (currencyChanged) {
      fx = await resolveFxRate(
        client,
        currency,
        baseCurrency,
        changes.manualFxRate
      );
    } else {
      if (
        !existingExpense.fx_rate ||
        !existingExpense.fx_base_currency
      ) {
        throw createError(
          "This expense is missing its FX snapshot. Please contact support.",
          500
        );
      }

      fx = {
        rate: existingExpense.fx_rate,
        source: existingExpense.fx_rate_source,
        provider: existingExpense.fx_provider,
        rateDate:
          existingExpense.fx_rate_date instanceof Date
            ? existingExpense.fx_rate_date.toISOString().slice(0, 10)
            : String(existingExpense.fx_rate_date).slice(0, 10),
      };
    }

    const converted = convertSplitsPreservingTotal(
      amountMinor,
      updatedSplits,
      fx.rate,
      currency,
      baseCurrency
    );

    await client.query(
      `UPDATE expenses
       SET description = $1,
           amount_minor = $2,
           currency = $3,
           paid_by = $4,
           category = $5,
           fx_base_currency = $6,
           fx_rate = $7,
           fx_rate_source = $8,
           fx_provider = $9,
           fx_rate_date = $10,
           fx_snapshot_at = CASE
             WHEN $11 THEN NOW()
             ELSE fx_snapshot_at
           END,
           fx_status = $8,
           base_amount_minor = $12
       WHERE id = $13
         AND group_id = $14`,
      [
        description,
        amountMinor,
        currency,
        paidBy,
        category,
        baseCurrency,
        fx.rate,
        fx.source,
        fx.provider,
        fx.rateDate,
        currencyChanged,
        converted.totalBaseAmountMinor.toString(),
        expenseId,
        groupId,
      ]
    );

    await client.query(
      `DELETE FROM expense_splits
       WHERE expense_id = $1`,
      [expenseId]
    );

    for (const split of converted.splits) {
      await client.query(
        `INSERT INTO expense_splits (
           expense_id,
           group_id,
           user_id,
           amount_minor,
           base_amount_minor
         )
         VALUES ($1, $2, $3, $4, $5)`,
        [
          expenseId,
          groupId,
          split.userId,
          String(split.amountMinor),
          split.baseAmountMinor.toString(),
        ]
      );
    }

    await client.query("COMMIT");

    return {
      id: expenseId,
      description,
      amount_minor: amountMinor,
      currency,
      paid_by: paidBy,
      category,
      base_amount_minor: converted.totalBaseAmountMinor.toString(),
      fx_base_currency: baseCurrency,
      fx_rate: fx.rate,
      fx_rate_source: fx.source,
      fx_provider: fx.provider,
      fx_rate_date: fx.rateDate,
      fx_status: fx.source,
      splits: converted.splits.map((split) => ({
        user_id: split.userId,
        amount_minor: String(split.amountMinor),
        base_amount_minor: split.baseAmountMinor.toString(),
      })),
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

// Delete an expense and its splits.
export const deleteExpense = async (
  groupId,
  expenseId,
  userId
) => {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const groupLock = await client.query(
      `SELECT id
       FROM groups
       WHERE id = $1
       FOR UPDATE`,
      [groupId]
    );

    if (groupLock.rowCount === 0) {
      throw createError("Group not found", 404);
    }

    const membership = await client.query(
      `SELECT 1
       FROM group_members
       WHERE group_id = $1
         AND user_id = $2
         AND left_at IS NULL
       FOR SHARE`,
      [groupId, userId]
    );

    if (membership.rowCount === 0) {
      throw createError("Group not found", 404);
    }

    const expenseResult = await client.query(
      `SELECT id
       FROM expenses
       WHERE id = $1
         AND group_id = $2
       FOR UPDATE`,
      [expenseId, groupId]
    );

    if (expenseResult.rowCount === 0) {
      throw createError("Expense not found", 404);
    }

    await client.query(
      `DELETE FROM expense_splits
       WHERE expense_id = $1`,
      [expenseId]
    );

    await client.query(
      `DELETE FROM expenses
       WHERE id = $1
         AND group_id = $2`,
      [expenseId, groupId]
    );

    await client.query("COMMIT");

    return { id: expenseId, deleted: true };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};