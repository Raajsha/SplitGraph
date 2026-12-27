
import pool from "../config/db.js";

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const promoteReplacementAdmin = async (
  client,
  groupId,
  leavingUserId
) => {
  const existingAdmin = await client.query(
    `SELECT user_id
     FROM group_members
     WHERE group_id = $1
       AND left_at IS NULL
       AND role = 'admin'
       AND user_id <> $2
     LIMIT 1`,
    [groupId, leavingUserId]
  );

  if (existingAdmin.rowCount > 0) return;

  const replacement = await client.query(
    `SELECT user_id
     FROM group_members
     WHERE group_id = $1
       AND left_at IS NULL
       AND user_id <> $2
     ORDER BY joined_at ASC
     LIMIT 1
     FOR UPDATE`,
    [groupId, leavingUserId]
  );

  if (replacement.rowCount === 0) {
    throw createError(
      "This is the last active member. Delete the group instead.",
      400
    );
  }

  await client.query(
    `UPDATE group_members
     SET role = 'admin'
     WHERE group_id = $1 AND user_id = $2`,
    [groupId, replacement.rows[0].user_id]
  );
};

const getActiveGroupForUpdate = async (client, groupId) => {
  const result = await client.query(
    `SELECT id
     FROM groups
     WHERE id = $1
     FOR UPDATE`,
    [groupId]
  );

  if (result.rowCount === 0) {
    throw createError("Group not found", 404);
  }
};

const requireActiveAdmin = async (
  client,
  groupId,
  userId
) => {
  const result = await client.query(
    `SELECT role
     FROM group_members
     WHERE group_id = $1
       AND user_id = $2
       AND left_at IS NULL
     FOR SHARE`,
    [groupId, userId]
  );

  if (
    result.rowCount === 0 ||
    result.rows[0].role !== "admin"
  ) {
    throw createError(
      "Only active group admins can perform this action",
      403
    );
  }
};

// Create a group and make its creator an admin.
export const createGroup = async (
  { name, description, baseCurrency },
  userId
) => {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const result = await client.query(
      `INSERT INTO groups
         (name, description, base_currency, created_by)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, description, base_currency,
                 created_by, created_at`,
      [
        name.trim(),
        description?.trim() || null,
        baseCurrency.toUpperCase(),
        userId,
      ]
    );

    const group = result.rows[0];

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

// Return only groups the user is still an active member of.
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
       AND gm.left_at IS NULL
     ORDER BY g.created_at DESC`,
    [userId]
  );

  return result.rows;
};

// Return group details to active members.
// The members array includes former members for financial history.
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
     WHERE g.id = $1
       AND gm.user_id = $2
       AND gm.left_at IS NULL`,
    [groupId, userId]
  );

  if (groupResult.rowCount === 0) {
    throw createError("Group not found", 404);
  }

  const membersResult = await pool.query(
    `SELECT
       u.id,
       u.name,
       u.email,
       gm.role,
       gm.joined_at,
       gm.left_at,
       (gm.left_at IS NULL) AS is_active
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

// Calculate balances for all historical members.
// Do not filter left_at in the balance query.
export const getGroupBalances = async (groupId, userId) => {
  const membershipResult = await pool.query(
    `SELECT g.base_currency
     FROM groups g
     INNER JOIN group_members gm
       ON gm.group_id = g.id
     WHERE g.id = $1
       AND gm.user_id = $2
       AND gm.left_at IS NULL`,
    [groupId, userId]
  );

  if (membershipResult.rowCount === 0) {
    throw createError("Group not found", 404);
  }

  const baseCurrency = membershipResult.rows[0].base_currency;

  const result = await pool.query(
    `WITH currencies AS (
       SELECT currency FROM expenses WHERE group_id = $1
       UNION
       SELECT currency FROM settlements WHERE group_id = $1
       UNION
       SELECT $2::CHAR(3)
       WHERE NOT EXISTS (
         SELECT 1 FROM expenses WHERE group_id = $1
         UNION ALL
         SELECT 1 FROM settlements WHERE group_id = $1
       )
     ),
     paid AS (
       SELECT paid_by AS user_id, currency,
              SUM(amount_minor)::BIGINT AS amount_minor
       FROM expenses
       WHERE group_id = $1
       GROUP BY paid_by, currency
     ),
     owed AS (
       SELECT es.user_id, e.currency,
              SUM(es.amount_minor)::BIGINT AS amount_minor
       FROM expense_splits es
       INNER JOIN expenses e ON e.id = es.expense_id
       WHERE e.group_id = $1
       GROUP BY es.user_id, e.currency
     ),
     sent AS (
       SELECT from_user_id AS user_id, currency,
              SUM(amount_minor)::BIGINT AS amount_minor
       FROM settlements
       WHERE group_id = $1
       GROUP BY from_user_id, currency
     ),
     received AS (
       SELECT to_user_id AS user_id, currency,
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
     INNER JOIN users u ON u.id = gm.user_id
     CROSS JOIN currencies c
     LEFT JOIN paid p
       ON p.user_id = gm.user_id AND p.currency = c.currency
     LEFT JOIN owed o
       ON o.user_id = gm.user_id AND o.currency = c.currency
     LEFT JOIN sent s
       ON s.user_id = gm.user_id AND s.currency = c.currency
     LEFT JOIN received r
       ON r.user_id = gm.user_id AND r.currency = c.currency
     WHERE gm.group_id = $1
     ORDER BY u.name ASC, c.currency ASC`,
    [groupId, baseCurrency]
  );

  return result.rows;
};

// Add a member, or reactivate an existing former member.
export const addGroupMember = async (
  groupId,
  email,
  requestingUserId
) => {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    await getActiveGroupForUpdate(client, groupId);
    await requireActiveAdmin(client, groupId, requestingUserId);

    const userResult = await client.query(
      `SELECT id, name, email
       FROM users
       WHERE email = $1`,
      [email.trim().toLowerCase()]
    );

    if (userResult.rowCount === 0) {
      throw createError(
        "No registered user found with this email",
        404
      );
    }

    const member = userResult.rows[0];

    const existing = await client.query(
      `SELECT left_at
       FROM group_members
       WHERE group_id = $1 AND user_id = $2
       FOR UPDATE`,
      [groupId, member.id]
    );

    if (existing.rowCount > 0) {
      if (existing.rows[0].left_at === null) {
        throw createError(
          "This user is already an active group member",
          409
        );
      }

      await client.query(
        `UPDATE group_members
         SET left_at = NULL,
             role = 'member',
             joined_at = NOW()
         WHERE group_id = $1 AND user_id = $2`,
        [groupId, member.id]
      );
    } else {
      await client.query(
        `INSERT INTO group_members (group_id, user_id, role)
         VALUES ($1, $2, 'member')`,
        [groupId, member.id]
      );
    }

    await client.query("COMMIT");
    return member;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

// Admin removes an active member. Financial history is retained.
export const removeGroupMember = async (
  groupId,
  targetUserId,
  requestingUserId
) => {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    await getActiveGroupForUpdate(client, groupId);
    await requireActiveAdmin(client, groupId, requestingUserId);

    if (targetUserId === requestingUserId) {
      throw createError(
        "Use Leave group to remove yourself",
        400
      );
    }

    const target = await client.query(
      `SELECT role
       FROM group_members
       WHERE group_id = $1
         AND user_id = $2
         AND left_at IS NULL
       FOR UPDATE`,
      [groupId, targetUserId]
    );

    if (target.rowCount === 0) {
      throw createError("Active group member not found", 404);
    }

    await client.query(
      `UPDATE group_members
       SET left_at = NOW()
       WHERE group_id = $1 AND user_id = $2`,
      [groupId, targetUserId]
    );

    if (target.rows[0].role === "admin") {
      await promoteReplacementAdmin(
        client,
        groupId,
        targetUserId
      );
    }

    await client.query("COMMIT");

    return { userId: targetUserId };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

// An active member leaves the group voluntarily.
export const leaveGroup = async (groupId, userId) => {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    await getActiveGroupForUpdate(client, groupId);

    const membership = await client.query(
      `SELECT role
       FROM group_members
       WHERE group_id = $1
         AND user_id = $2
         AND left_at IS NULL
       FOR UPDATE`,
      [groupId, userId]
    );

    if (membership.rowCount === 0) {
      throw createError("You are not an active member of this group", 404);
    }

    const activeCount = await client.query(
      `SELECT COUNT(*)::INTEGER AS count
       FROM group_members
       WHERE group_id = $1 AND left_at IS NULL`,
      [groupId]
    );

    if (activeCount.rows[0].count <= 1) {
      throw createError(
        "You are the last active member. Delete the group instead.",
        400
      );
    }

    await client.query(
      `UPDATE group_members
       SET left_at = NOW()
       WHERE group_id = $1 AND user_id = $2`,
      [groupId, userId]
    );

    if (membership.rows[0].role === "admin") {
      await promoteReplacementAdmin(client, groupId, userId);
    }

    await client.query("COMMIT");

    return { userId };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

// Permanently delete a group and its dependent financial records.
export const deleteGroup = async (groupId, requestingUserId) => {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    await getActiveGroupForUpdate(client, groupId);
    await requireActiveAdmin(client, groupId, requestingUserId);

    await client.query(
      `DELETE FROM settlements WHERE group_id = $1`,
      [groupId]
    );

    await client.query(
      `DELETE FROM expense_splits WHERE group_id = $1`,
      [groupId]
    );

    await client.query(
      `DELETE FROM expenses WHERE group_id = $1`,
      [groupId]
    );

    await client.query(
      `DELETE FROM group_members WHERE group_id = $1`,
      [groupId]
    );

    await client.query(
      `DELETE FROM groups WHERE id = $1`,
      [groupId]
    );

    await client.query("COMMIT");

    return { groupId, deleted: true };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};
