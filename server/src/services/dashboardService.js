
import pool from "../config/db.js";

export const getDashboardData = async (userId) => {
  const groupsResult = await pool.query(
    `WITH active_groups AS (
       SELECT
         g.id,
         g.name,
         g.base_currency,
         COUNT(active_members.user_id)::INTEGER AS member_count
       FROM groups g
       INNER JOIN group_members mine
         ON mine.group_id = g.id
        AND mine.user_id = $1
        AND mine.left_at IS NULL
       INNER JOIN group_members active_members
         ON active_members.group_id = g.id
        AND active_members.left_at IS NULL
       GROUP BY g.id
     ),

     currencies AS (
       SELECT ag.id AS group_id, e.currency
       FROM active_groups ag
       INNER JOIN expenses e ON e.group_id = ag.id

       UNION

       SELECT ag.id AS group_id, s.currency
       FROM active_groups ag
       INNER JOIN settlements s ON s.group_id = ag.id

       UNION

       SELECT ag.id AS group_id, ag.base_currency AS currency
       FROM active_groups ag
       WHERE NOT EXISTS (
         SELECT 1 FROM expenses e WHERE e.group_id = ag.id
         UNION ALL
         SELECT 1 FROM settlements s WHERE s.group_id = ag.id
       )
     ),

     paid AS (
       SELECT group_id, paid_by AS user_id, currency,
              SUM(amount_minor)::BIGINT AS amount_minor
       FROM expenses
       GROUP BY group_id, paid_by, currency
     ),

     owed AS (
       SELECT e.group_id, es.user_id, e.currency,
              SUM(es.amount_minor)::BIGINT AS amount_minor
       FROM expense_splits es
       INNER JOIN expenses e ON e.id = es.expense_id
       GROUP BY e.group_id, es.user_id, e.currency
     ),

     sent AS (
       SELECT group_id, from_user_id AS user_id, currency,
              SUM(amount_minor)::BIGINT AS amount_minor
       FROM settlements
       GROUP BY group_id, from_user_id, currency
     ),

     received AS (
       SELECT group_id, to_user_id AS user_id, currency,
              SUM(amount_minor)::BIGINT AS amount_minor
       FROM settlements
       GROUP BY group_id, to_user_id, currency
     )

     SELECT
       ag.id AS group_id,
       ag.name AS group_name,
       ag.member_count,
       c.currency,
       (
         COALESCE(p.amount_minor, 0)
         - COALESCE(o.amount_minor, 0)
         + COALESCE(s.amount_minor, 0)
         - COALESCE(r.amount_minor, 0)
       )::TEXT AS net_balance_minor
     FROM active_groups ag
     INNER JOIN currencies c ON c.group_id = ag.id
     LEFT JOIN paid p
       ON p.group_id = ag.id
      AND p.user_id = $1
      AND p.currency = c.currency
     LEFT JOIN owed o
       ON o.group_id = ag.id
      AND o.user_id = $1
      AND o.currency = c.currency
     LEFT JOIN sent s
       ON s.group_id = ag.id
      AND s.user_id = $1
      AND s.currency = c.currency
     LEFT JOIN received r
       ON r.group_id = ag.id
      AND r.user_id = $1
      AND r.currency = c.currency
     ORDER BY ag.name ASC, c.currency ASC`,
    [userId]
  );

  const groups = groupsResult.rows;

  const summaryMap = new Map();

  for (const group of groups) {
    const currency = group.currency.trim();
    const balance = BigInt(group.net_balance_minor);

    if (!summaryMap.has(currency)) {
      summaryMap.set(currency, {
        currency,
        you_owe_minor: 0n,
        you_are_owed_minor: 0n,
      });
    }

    const summary = summaryMap.get(currency);

    if (balance < 0n) {
      summary.you_owe_minor += -balance;
    } else if (balance > 0n) {
      summary.you_are_owed_minor += balance;
    }
  }

  const summary = Array.from(summaryMap.values()).map((item) => ({
    currency: item.currency,
    you_owe_minor: item.you_owe_minor.toString(),
    you_are_owed_minor: item.you_are_owed_minor.toString(),
  }));

  const categorySpendingResult = await pool.query(
    `SELECT
       COALESCE(e.category, 'Other') AS category,
       e.currency,
       SUM(es.amount_minor)::TEXT AS amount_minor
     FROM expenses e
     INNER JOIN expense_splits es
       ON es.expense_id = e.id
     INNER JOIN group_members gm
       ON gm.group_id = e.group_id
       AND gm.user_id = es.user_id
       AND gm.left_at IS NULL
     WHERE es.user_id = $1
       AND EXISTS (
         SELECT 1
         FROM group_members active_member
         WHERE active_member.group_id = e.group_id
           AND active_member.user_id = $1
           AND active_member.left_at IS NULL
       )
     GROUP BY COALESCE(e.category, 'Other'), e.currency
     ORDER BY e.currency ASC, SUM(es.amount_minor) DESC`,
     [userId]
  );

  const activityResult = await pool.query(
    `WITH active_groups AS (
       SELECT g.id, g.name
       FROM groups g
       INNER JOIN group_members gm ON gm.group_id = g.id
       WHERE gm.user_id = $1
         AND gm.left_at IS NULL
     ),

     activity AS (
       SELECT
         e.id,
         e.group_id,
         ag.name AS group_name,
         'expense'::TEXT AS type,
         e.description AS title,
         e.amount_minor::TEXT AS amount_minor,
         e.currency,
         e.category,
         e.expense_date AS occurred_at,
         payer.name AS actor_name,
         NULL::TEXT AS from_name,
         NULL::TEXT AS to_name,
         NULL::TEXT AS created_by_name
       FROM expenses e
       INNER JOIN active_groups ag ON ag.id = e.group_id
       INNER JOIN users payer ON payer.id = e.paid_by

       UNION ALL

       SELECT
         s.id,
         s.group_id,
         ag.name AS group_name,
         'settlement'::TEXT AS type,
         'Settlement'::TEXT AS title,
         s.amount_minor::TEXT AS amount_minor,
         s.currency,
         NULL::TEXT as category,
         s.settled_at AS occurred_at,
         recorder.name AS actor_name,
         payer.name AS from_name,
         receiver.name AS to_name,
         recorder.name AS created_by_name
       FROM settlements s
       INNER JOIN active_groups ag ON ag.id = s.group_id
       INNER JOIN users payer ON payer.id = s.from_user_id
       INNER JOIN users receiver ON receiver.id = s.to_user_id
       INNER JOIN users recorder ON recorder.id = s.created_by
     )

     SELECT *
     FROM activity
     ORDER BY occurred_at DESC
     LIMIT 10`,
    [userId]
  );

    return {
    summary,
    groups,
    activities: activityResult.rows,
    category_spending: categorySpendingResult.rows,
    active_group_count: new Set(
      groups.map((group) => group.group_id)
    ).size,
  };
};

export const getDashboardSpendingYears = async (userId) => {
  const result = await pool.query(
    `SELECT DISTINCT
       EXTRACT(YEAR FROM e.expense_date)::INTEGER AS year
     FROM expenses e
     INNER JOIN expense_splits es
       ON es.expense_id = e.id
     WHERE es.user_id = $1
       AND EXISTS (
         SELECT 1
         FROM group_members gm
         WHERE gm.group_id = e.group_id
           AND gm.user_id = $1
           AND gm.left_at IS NULL
       )
     ORDER BY year DESC`,
    [userId]
  );

  return result.rows.map((row) => row.year);
};

export const getDashboardSpending = async (userId, months) => {
  const sortedMonths = [...months].sort();

  const startMonth = sortedMonths[0];
  const endMonth = sortedMonths[sortedMonths.length - 1];

  const queryParams = [
    userId,
    `${startMonth}-01`,
    `${endMonth}-01`,
    sortedMonths,
  ];

  const monthlyResult = await pool.query(
    `SELECT
       TO_CHAR(
         DATE_TRUNC('month', e.expense_date),
         'YYYY-MM'
       ) AS month,
       e.currency,
       SUM(es.amount_minor)::TEXT AS amount_minor
     FROM expenses e
     INNER JOIN expense_splits es
       ON es.expense_id = e.id
     WHERE es.user_id = $1
       AND e.expense_date >= $2::DATE
       AND e.expense_date < ($3::DATE + INTERVAL '1 month')
       AND TO_CHAR(
         DATE_TRUNC('month', e.expense_date),
         'YYYY-MM'
       ) = ANY($4::TEXT[])
       AND EXISTS (
         SELECT 1
         FROM group_members gm
         WHERE gm.group_id = e.group_id
           AND gm.user_id = $1
           AND gm.left_at IS NULL
       )
     GROUP BY
       DATE_TRUNC('month', e.expense_date),
       e.currency
     ORDER BY
       e.currency ASC,
       DATE_TRUNC('month', e.expense_date) ASC`,
    queryParams
  );

  return monthlyResult.rows;
};