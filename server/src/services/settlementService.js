
import pool from "../config/db.js";
import { calculateGroupBalances } from "./balanceService.js";

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

export const recordSettlement = async (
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
      "A member cannot settle a payment with themselves",
      400
    );
  }

  const paymentAmount = BigInt(amountMinor);
  const normalizedCurrency = currency.toUpperCase();

  const client = await pool.connect();
  let transactionStarted = false;

  try {
    await client.query("BEGIN");
    transactionStarted = true;

    // Lock the group row so simultaneous settlement requests
    // for this group are processed one at a time.
    const groupResult = await client.query(
      `SELECT id FROM groups WHERE id = $1 FOR UPDATE`,
      [groupId]
    );

    if (groupResult.rows.length === 0) {
      throw createError("Group not found", 404);
    }

    // This also verifies that the person recording the payment
    // is a member of the group.
    const balances = await calculateGroupBalances(
      groupId,
      createdBy,
      client
    );

    const sender = balances.find(
      (balance) =>
        balance.user_id === fromUserId &&
        balance.currency === normalizedCurrency
    );

    const receiver = balances.find(
      (balance) =>
        balance.user_id === toUserId &&
        balance.currency === normalizedCurrency
    );

    if (!sender || !receiver) {
      throw createError(
        "Both members must have a balance in the selected currency",
        400
      );
    }

    const senderBalance = BigInt(sender.net_balance_minor);
    const receiverBalance = BigInt(receiver.net_balance_minor);

    if (senderBalance >= 0n) {
      throw createError(
        "The sender does not currently owe money",
        400
      );
    }

    if (receiverBalance <= 0n) {
      throw createError(
        "The recipient is not currently owed money",
        400
      );
    }

    const senderDebt = -senderBalance;

    if (paymentAmount > senderDebt) {
      throw createError(
        "Payment exceeds the sender's outstanding debt",
        400
      );
    }

    if (paymentAmount > receiverBalance) {
      throw createError(
        "Payment exceeds the recipient's outstanding credit",
        400
      );
    }

    const result = await client.query(
      `
      INSERT INTO settlements (
        group_id,
        from_user_id,
        to_user_id,
        amount_minor,
        currency,
        created_by
      )
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING *
      `,
      [
        groupId,
        fromUserId,
        toUserId,
        paymentAmount.toString(),
        normalizedCurrency,
        createdBy,
      ]
    );

    await client.query("COMMIT");
    transactionStarted = false;

    return {
      ...result.rows[0],
      from_name: sender.name,
      to_name: receiver.name,
    };
  } catch (error) {
    if (transactionStarted) {
      await client.query("ROLLBACK");
    }

    throw error;
  } finally {
    client.release();
  }
};


export const getGroupSettlementHistory = async (groupId, userId) => {
  // Only group members can access settlement history.
  const membership = await pool.query(
    `SELECT 1
     FROM group_members
     WHERE group_id = $1 AND user_id = $2`,
    [groupId, userId]
  );

  if (membership.rows.length === 0) {
    throw createError("Group not found", 404);
  }

  const result = await pool.query(
    `
    SELECT
      s.id,
      s.group_id,
      s.from_user_id,
      sender.name AS from_name,
      s.to_user_id,
      receiver.name AS to_name,
      s.amount_minor::text AS amount_minor,
      s.currency,
      s.created_by,
      creator.name AS created_by_name,
      s.settled_at

    FROM settlements s

    INNER JOIN users sender
      ON sender.id = s.from_user_id

    INNER JOIN users receiver
      ON receiver.id = s.to_user_id

    INNER JOIN users creator
      ON creator.id = s.created_by

    WHERE s.group_id = $1

    ORDER BY s.settled_at DESC, s.id DESC;
    `,
    [groupId]
  );

  return result.rows;
};
