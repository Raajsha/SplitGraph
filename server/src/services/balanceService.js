
import pool from "../config/db.js";

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

export const calculateGroupBalances = async (
  groupId,
  userId,
  queryable = pool
) => {
  // Verify that the requesting user belongs to this group.
  const membership = await queryable.query(
    `SELECT 1
     FROM group_members
     WHERE group_id = $1 AND user_id = $2`,
    [groupId, userId]
  );

  if (membership.rows.length === 0) {
    throw createError("Group not found", 404);
  }

  const result = await queryable.query(
    `
    WITH group_currencies AS (
      SELECT currency
      FROM expenses
      WHERE group_id = $1

      UNION

      SELECT currency
      FROM settlements
      WHERE group_id = $1
    ),

    paid_totals AS (
      SELECT
        paid_by AS user_id,
        currency,
        SUM(amount_minor) AS total_paid_minor
      FROM expenses
      WHERE group_id = $1
      GROUP BY paid_by, currency
    ),

    owed_totals AS (
      SELECT
        es.user_id,
        e.currency,
        SUM(es.amount_minor) AS total_owed_minor
      FROM expense_splits es
      INNER JOIN expenses e
        ON e.id = es.expense_id
      WHERE e.group_id = $1
      GROUP BY es.user_id, e.currency
    ),

    settlements_sent AS (
      SELECT
        from_user_id AS user_id,
        currency,
        SUM(amount_minor) AS total_sent_minor
      FROM settlements
      WHERE group_id = $1
      GROUP BY from_user_id, currency
    ),

    settlements_received AS (
      SELECT
        to_user_id AS user_id,
        currency,
        SUM(amount_minor) AS total_received_minor
      FROM settlements
      WHERE group_id = $1
      GROUP BY to_user_id, currency
    )

    SELECT
      u.id AS user_id,
      u.name,
      u.email,
      gc.currency,

      COALESCE(pt.total_paid_minor, 0)::text
        AS total_paid_minor,

      COALESCE(ot.total_owed_minor, 0)::text
        AS total_owed_minor,

      COALESCE(ss.total_sent_minor, 0)::text
        AS total_settlements_sent_minor,

      COALESCE(sr.total_received_minor, 0)::text
        AS total_settlements_received_minor,

      (
        COALESCE(pt.total_paid_minor, 0)
        - COALESCE(ot.total_owed_minor, 0)
        + COALESCE(ss.total_sent_minor, 0)
        - COALESCE(sr.total_received_minor, 0)
      )::text AS net_balance_minor

    FROM group_members gm

    INNER JOIN users u
      ON u.id = gm.user_id

    CROSS JOIN group_currencies gc

    LEFT JOIN paid_totals pt
      ON pt.user_id = gm.user_id
      AND pt.currency = gc.currency

    LEFT JOIN owed_totals ot
      ON ot.user_id = gm.user_id
      AND ot.currency = gc.currency

    LEFT JOIN settlements_sent ss
      ON ss.user_id = gm.user_id
      AND ss.currency = gc.currency

    LEFT JOIN settlements_received sr
      ON sr.user_id = gm.user_id
      AND sr.currency = gc.currency

    WHERE gm.group_id = $1

    ORDER BY gc.currency, u.name;
    `,
    [groupId]
  );

  const balances = result.rows;

  // Verify that balances total zero independently per currency.
  const currencyTotals = new Map();

  for (const balance of balances) {
    const currency = balance.currency;
    const currentTotal = currencyTotals.get(currency) || 0n;

    currencyTotals.set(
      currency,
      currentTotal + BigInt(balance.net_balance_minor)
    );
  }

  for (const [currency, total] of currencyTotals) {
    if (total !== 0n) {
      throw new Error(
        `Balance calculation invariant failed for ${currency}`
      );
    }
  }

  return balances;
};
