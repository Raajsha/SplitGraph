
import pool from "../config/db.js";

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

// Calculate equal splits without losing paise
const calculateEqualSplits = (totalAmount, participantIds) => {
  const baseAmount = Math.floor(
    totalAmount / participantIds.length
  );

  const remainder = totalAmount % participantIds.length;

  return participantIds.map((userId, index) => ({
    userId,
    amountMinor: baseAmount + (index < remainder ? 1 : 0),
  }));
};


// Create an expense and its splits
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
  } = expenseData;

  let splits;

  if (splitType === "equal") {
    splits = calculateEqualSplits(
      amountMinor,
      expenseData.participantIds
    );
  } else {
    splits = expenseData.splits;
  }

  // Ensure all split amounts add up to the expense total
  const splitTotal = splits.reduce(
    (total, split) => total + split.amountMinor,
    0
  );

  if (splitTotal !== amountMinor) {
    throw createError(
      "The sum of splits must equal the expense amount",
      400
    );
  }

  // Prevent duplicate participants
  const participantIds = splits.map((split) => split.userId);

  if (new Set(participantIds).size !== participantIds.length) {
    throw createError(
      "A participant cannot appear more than once",
      400
    );
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    // Prevent expense changes while a settlement is being validated.
    const groupLock = await client.query(
      `SELECT id
      FROM groups
      WHERE id = $1
      FOR UPDATE`,
      [groupId]
    );

    if (groupLock.rows.length === 0) {
      throw createError("Group not found", 404);
    }

    // Verify that the payer and all participants belong to this group
    const requiredUserIds = [ ...new Set([userId, paidBy, ...participantIds]),];

    const membersResult = await client.query(
      `SELECT user_id
       FROM group_members
       WHERE group_id = $1
         AND user_id = ANY($2::uuid[])
         AND left_at IS NULL
       FOR SHARE`,
      [groupId, requiredUserIds]
    );

    if (membersResult.rows.length !== requiredUserIds.length) {
      throw createError(
        "The payer and all participants must belong to this group",
        400
      );
    }

    // Insert the main expense record
    const expenseResult = await client.query(
      `INSERT INTO expenses (
         group_id,
         paid_by,
         description,
         amount_minor,
         currency,
         category
       )
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [
        groupId,
        paidBy,
        description.trim(),
        amountMinor,
        currency.toUpperCase(),
        category
      ]
    );

    const expense = expenseResult.rows[0];

    // Insert each participant's share
    for (const split of splits) {
      await client.query(
        `INSERT INTO expense_splits (
           expense_id,
           group_id,
           user_id,
           amount_minor
         )
         VALUES ($1, $2, $3, $4)`,
        [
          expense.id,
          groupId,
          split.userId,
          split.amountMinor,
        ]
      );
    }

    await client.query("COMMIT");

    return {
      ...expense,
      splits: splits.map((split) => ({
        user_id: split.userId,
        amount_minor: String(split.amountMinor),
      })),
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};


// Get all expenses in a group
export const getGroupExpenses = async (groupId, userId) => {
  const membership = await pool.query(
    `SELECT 1
     FROM group_members
     WHERE group_id = $1 AND user_id = $2 AND left_at IS NULL`,
    [groupId, userId]
  );

  if (membership.rows.length === 0) {
    throw createError("Group not found", 404);
  }

  const result = await pool.query(
    `SELECT
       e.id,
       e.description,
       e.amount_minor,
       e.currency,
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


// Get one expense with all its splits
export const getExpenseDetails = async (
  groupId,
  expenseId,
  userId
) => {
  const membership = await pool.query(
    `SELECT 1
     FROM group_members
     WHERE group_id = $1 AND user_id = $2 AND left_at IS NULL`,
    [groupId, userId]
  );

  if (membership.rows.length === 0) {
    throw createError("Group not found", 404);
  }

  const expenseResult = await pool.query(
    `SELECT
       e.id,
       e.group_id,
       e.description,
       e.amount_minor,
       e.currency,
       e.expense_date,
       e.created_at,
       e.paid_by,
       e.category,
       u.name AS payer_name
     FROM expenses e
     INNER JOIN users u ON u.id = e.paid_by
     WHERE e.id = $1 AND e.group_id = $2`,
    [expenseId, groupId]
  );

  if (expenseResult.rows.length === 0) {
    throw createError("Expense not found", 404);
  }

  const splitsResult = await pool.query(
    `SELECT
       es.user_id,
       u.name,
       es.amount_minor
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


export const updateExpense = async (
  groupId,
  expenseId,
  userId,
  changes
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

    if (groupLock.rows.length === 0) {
      throw createError("Group not found", 404);
    }

    // Confirm that the requester belongs to this group.
    const membershipResult = await client.query(
      `SELECT 1
       FROM group_members
       WHERE group_id = $1 AND user_id = $2 AND left_at IS NULL
       FOR SHARE`,
      [groupId, userId]
    );

    if (membershipResult.rowCount === 0) {
      throw createError("You are not a member of this group.", 403);
    }

    // Retrieve and lock the expense.
    const expenseResult = await client.query(
      `SELECT
         id,
         description,
         amount_minor,
         currency,
         paid_by,
         category
       FROM expenses
       WHERE id = $1 AND group_id = $2
       FOR UPDATE`,
      [expenseId, groupId]
    );

    if (expenseResult.rowCount === 0) {
      throw createError("Expense not found.", 404);
    }

    const existingExpense = expenseResult.rows[0];

    // Retrieve the existing splits.
    const existingSplitsResult = await client.query(
      `SELECT user_id, amount_minor
       FROM expense_splits
       WHERE expense_id = $1
       ORDER BY user_id`,
      [expenseId]
    );

    const existingSplits = existingSplitsResult.rows.map((split) => ({
      userId: split.user_id,
      amountMinor: Number(split.amount_minor),
    }));

    // Retain existing values unless the request supplies replacements.
    const description = changes.description ?? existingExpense.description;

    const amountMinor = changes.amountMinor ?? Number(existingExpense.amount_minor);

    const currency = changes.currency ?? existingExpense.currency;

    const paidBy = changes.paidBy ?? existingExpense.paid_by;

    const category = changes.category ?? existingExpense.category;

    let updatedSplits = existingSplits;

    // Recalculate equal splits when participantIds are supplied.
    if (changes.participantIds) {
      updatedSplits = calculateEqualSplits(
        amountMinor,
        changes.participantIds
      );
    }

    // Replace splits when custom splits are supplied.
    else if (changes.splits) {
      updatedSplits = changes.splits;
    }

    // Validate that no participant appears more than once.
    const participantIds = updatedSplits.map(
      (split) => split.userId
    );

    if (new Set(participantIds).size !== participantIds.length) {
      throw createError("Duplicate participants are not allowed.", 400);
    }

    // Ensure all shares add up to the expense total.
    const splitTotal = updatedSplits.reduce(
      (total, split) => total + BigInt(split.amountMinor),
      0n
    );

    if (splitTotal !== BigInt(amountMinor)) {
      throw createError(
        "The split amounts must add up to the expense total. Provide updated split details.",
        400
      );
    }

    // Verify the payer and all participants belong to the group.
    const requiredUserIds = [...new Set([paidBy, ...participantIds])];

    const membersResult = await client.query(
      `SELECT user_id
       FROM group_members
       WHERE group_id = $1
       AND user_id = ANY($2::uuid[]) 
       AND left_at IS NULL
       FOR SHARE`,
      [groupId, requiredUserIds]
    );

    if (membersResult.rowCount !== requiredUserIds.length) {
      throw createError(
        "The payer and all participants must belong to this group.",
        400
      );
    }

    // Update the expense.
    await client.query(
      `UPDATE expenses
       SET description = $1,
           amount_minor = $2,
           currency = $3,
           paid_by = $4,
           category = $5
       WHERE id = $6 AND group_id = $7`,
      [
        description,
        amountMinor,
        currency.toUpperCase(),
        paidBy,
        category,
        expenseId,
        groupId,
      ]
    );

    // Replace the old splits with the updated splits.
    await client.query(
      `DELETE FROM expense_splits
       WHERE expense_id = $1`,
      [expenseId]
    );

    for (const split of updatedSplits) {
      await client.query(
        `INSERT INTO expense_splits
        (expense_id, group_id, user_id, amount_minor)
        VALUES ($1, $2, $3, $4)`,
        [ expenseId, groupId, split.userId, split.amountMinor ]
      );
    }

    await client.query("COMMIT");

    return {
      id: expenseId,
      description,
      amount_minor: amountMinor,
      currency: currency.toUpperCase(),
      paid_by: paidBy,
      category : category,
      splits: updatedSplits,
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

    if (groupLock.rows.length === 0) {
      throw createError("Group not found", 404);
    }

    // Verify group membership.
    const membership = await client.query(
      `SELECT 1
       FROM group_members
       WHERE group_id = $1
         AND user_id = $2
         AND left_at IS NULL
       FOR SHARE`,
      [groupId, userId]
    );

    if (membership.rows.length === 0) {
      throw createError("Group not found", 404);
    }

    // Verify expense ownership by group.
    const expenseResult = await client.query(
      `SELECT id
       FROM expenses
       WHERE id = $1
         AND group_id = $2
       FOR UPDATE`,
      [expenseId, groupId]
    );

    if (expenseResult.rows.length === 0) {
      throw createError("Expense not found", 404);
    }

    // Delete splits first.
    await client.query(
      `DELETE FROM expense_splits
       WHERE expense_id = $1`,
      [expenseId]
    );

    // Delete the expense.
    await client.query(
      `DELETE FROM expenses
       WHERE id = $1
         AND group_id = $2`,
      [expenseId, groupId]
    );

    await client.query("COMMIT");

    return {
      id: expenseId,
      deleted: true,
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};
