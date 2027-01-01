import pool from "../config/db.js";

export const getGlobalExpenses = async (userId) => {
  const result = await pool.query(
    `SELECT
      e.id,
      e.group_id,
      g.name AS group_name,
      e.description,
      e.amount_minor::TEXT AS amount_minor,
      e.currency,
      e.expense_date,
      e.created_at,
      e.paid_by,
      e.category,
      e.base_amount_minor::TEXT AS base_amount_minor,
      e.fx_base_currency,
      e.fx_rate::TEXT AS fx_rate,
      e.fx_rate_source,
      e.fx_rate_date,
      e.fx_snapshot_at,
      e.fx_status,
      u.name AS payer_name,
      COUNT(es.id)::INTEGER AS split_count
     FROM expenses e
     INNER JOIN groups g
      ON g.id = e.group_id
     INNER JOIN group_members gm
      ON gm.group_id = e.group_id
      AND gm.user_id = $1
      AND gm.left_at IS NULL
     INNER JOIN users u
      ON u.id = e.paid_by
     LEFT JOIN expense_splits es
      ON es.expense_id = e.id
     GROUP BY
      e.id,
      g.name,
      u.name
     ORDER BY
      e.expense_date DESC,
      e.created_at DESC
     LIMIT 100`,
    [userId]
  );

  return result.rows;
};