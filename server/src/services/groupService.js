
import pool from "../config/db.js";

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

// Create a group and automatically make its creator an admin.
export const createGroup = async (
  { name, description, baseCurrency },
  userId
) => {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const groupResult = await client.query(
      `INSERT INTO groups (name, description, base_currency, created_by)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, description, base_currency, created_by, created_at`,
      [
        name.trim(),
        description?.trim() || null,
        baseCurrency.toUpperCase(),
        userId,
      ]
    );

    const group = groupResult.rows[0];

    await client.query(
      `INSERT INTO group_members (group_id, user_id, role)
       VALUES ($1, $2, 'admin')`,
      [group.id, userId]
    );

    await client.query("COMMIT");

    return group;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

// Get all groups belonging to a user.
export const getUserGroups = async (userId) => {
  const result = await pool.query(
    `SELECT
       g.id,
       g.name,
       g.description,
       g.base_currency,
       g.created_by,
       g.created_at,
       gm.role
     FROM groups g
     INNER JOIN group_members gm
       ON g.id = gm.group_id
     WHERE gm.user_id = $1
     ORDER BY g.created_at DESC`,
    [userId]
  );

  return result.rows;
};

// Get details of a group, including its members.
export const getGroupDetails = async (groupId, userId) => {
  const groupResult = await pool.query(
    `SELECT
       g.id,
       g.name,
       g.description,
       g.base_currency,
       g.created_by,
       g.created_at,
       gm.role AS current_user_role
     FROM groups g
     INNER JOIN group_members gm
       ON g.id = gm.group_id
     WHERE g.id = $1 AND gm.user_id = $2`,
    [groupId, userId]
  );

  if (groupResult.rows.length === 0) {
    throw createError("Group not found", 404);
  }

  const membersResult = await pool.query(
    `SELECT
       u.id,
       u.name,
       u.email,
       gm.role,
       gm.joined_at
     FROM group_members gm
     INNER JOIN users u ON u.id = gm.user_id
     WHERE gm.group_id = $1
     ORDER BY gm.joined_at ASC`,
    [groupId]
  );

  return {
    ...groupResult.rows[0],
    members: membersResult.rows,
  };
};

// Get the net balance of every member, separately for each currency.
export const getGroupBalances = async (groupId, userId) => {
  // Verify that the requesting user belongs to this group.
  const membershipResult = await pool.query(
    `SELECT g.base_currency
     FROM groups g
     INNER JOIN group_members gm
       ON gm.group_id = g.id
     WHERE g.id = $1 AND gm.user_id = $2`,
    [groupId, userId]
  );

  if (membershipResult.rows.length === 0) {
    throw createError("Group not found", 404);
  }

  const baseCurrency = membershipResult.rows[0].base_currency;

  const result = await pool.query(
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

// Add an existing user to a group.
export const addGroupMember = async (
  groupId,
  email,
  requestingUserId
) => {
  const normalizedEmail = email.trim().toLowerCase();

  const adminResult = await pool.query(
    `SELECT role
     FROM group_members
     WHERE group_id = $1 AND user_id = $2`,
    [groupId, requestingUserId]
  );

  if (
    adminResult.rows.length === 0 ||
    adminResult.rows[0].role !== "admin"
  ) {
    throw createError("Only group admins can add members", 403);
  }

  const userResult = await pool.query(
    `SELECT id, name, email
     FROM users
     WHERE email = $1`,
    [normalizedEmail]
  );

  if (userResult.rows.length === 0) {
    throw createError(
      "No registered user found with this email",
      404
    );
  }

  const newUser = userResult.rows[0];

  try {
    await pool.query(
      `INSERT INTO group_members (group_id, user_id, role)
       VALUES ($1, $2, 'member')`,
      [groupId, newUser.id]
    );
  } catch (error) {
    if (error.code === "23505") {
      throw createError(
        "This user is already a group member",
        409
      );
    }

    throw error;
  }

  return newUser;
};

// Remove a member from a group.
export const removeGroupMember = async (
  groupId,
  targetUserId,
  requestingUserId
) => {
  const adminResult = await pool.query(
    `SELECT role
     FROM group_members
     WHERE group_id = $1 AND user_id = $2`,
    [groupId, requestingUserId]
  );

  if (
    adminResult.rows.length === 0 ||
    adminResult.rows[0].role !== "admin"
  ) {
    throw createError(
      "Only group admins can remove members",
      403
    );
  }

  if (targetUserId === requestingUserId) {
    throw createError(
      "An admin cannot remove themselves",
      400
    );
  }

  // Preserve financial history.
  const financialRecords = await pool.query(
    `SELECT
       EXISTS (
         SELECT 1 FROM expenses
         WHERE group_id = $1 AND paid_by = $2
       )
       OR EXISTS (
         SELECT 1 FROM expense_splits
         WHERE group_id = $1 AND user_id = $2
       )
       OR EXISTS (
         SELECT 1 FROM settlements
         WHERE group_id = $1
           AND (from_user_id = $2 OR to_user_id = $2)
       ) AS has_records`,
    [groupId, targetUserId]
  );

  if (financialRecords.rows[0].has_records) {
    throw createError(
      "This member has financial history and cannot be removed yet",
      409
    );
  }

  const result = await pool.query(
    `DELETE FROM group_members
     WHERE group_id = $1 AND user_id = $2
     RETURNING user_id`,
    [groupId, targetUserId]
  );

  if (result.rowCount === 0) {
    throw createError("Group member not found", 404);
  }

  return { userId: targetUserId };
};
