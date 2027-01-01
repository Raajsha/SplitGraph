
import pool from "../config/db.js";
import {
  getSettlementPlan,
} from "./settlementService.js";

export const getGlobalSettlementData = async (userId) => {
  const groupsResult = await pool.query(
    `SELECT g.id, g.name, g.base_currency
     FROM groups g
     INNER JOIN group_members gm
       ON gm.group_id = g.id
     WHERE gm.user_id = $1
       AND gm.left_at IS NULL
     ORDER BY g.name ASC`,
    [userId]
  );

  const groups = groupsResult.rows;

  const plans = await Promise.all(
    groups.map(async (group) => {
      const plan = await getSettlementPlan(group.id, userId);

      return plan.map((item) => ({
        ...item,
        group_id: group.id,
        group_name: group.name,
      }));
    })
  );

  const historyResult = await pool.query(
    `SELECT
      s.id,
      s.group_id,
      g.name AS group_name,
      s.from_user_id,
      payer.name AS from_name,
      s.to_user_id,
      receiver.name AS to_name,
      s.amount_minor::TEXT AS amount_minor,
      s.currency,
      s.base_amount_minor::TEXT AS base_amount_minor,
      s.fx_base_currency,
      s.fx_rate::TEXT AS fx_rate,
      s.fx_rate_source,
      s.fx_rate_date,
      s.fx_snapshot_at,
      s.fx_status,
      s.created_by,
      recorder.name AS created_by_name,
      s.settled_at
     FROM settlements s
     INNER JOIN groups g
      ON g.id = s.group_id
     INNER JOIN group_members gm
      ON gm.group_id = g.id
      AND gm.user_id = $1
      AND gm.left_at IS NULL
     INNER JOIN users payer
      ON payer.id = s.from_user_id
     INNER JOIN users receiver
      ON receiver.id = s.to_user_id
     INNER JOIN users recorder
      ON recorder.id = s.created_by
     ORDER BY s.settled_at DESC
     LIMIT 100`,
    [userId]
  );

  return {
    groups,
    plans: plans.flat(),
    history: historyResult.rows,
  };
};
