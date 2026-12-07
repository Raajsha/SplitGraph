
import pool from "../config/db.js";

// Create a group and automatically make its creator an admin
export const createGroup = async ({ name, description, baseCurrency }, userId) => {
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


// Get all groups belonging to a user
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


// Get details of a group, including its members
export const getGroupDetails = async (groupId, userId) => {
  // Verify that the requesting user belongs to this group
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
    const error = new Error("Group not found");
    error.statusCode = 404;
    throw error;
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


// Add an existing user to a group
export const addGroupMember = async (groupId, email, requestingUserId) => {
  const normalizedEmail = email.trim().toLowerCase();

  // Only an admin can add members
  const adminResult = await pool.query(
    `SELECT role
     FROM group_members
     WHERE group_id = $1 AND user_id = $2`,
    [groupId, requestingUserId]
  );

  if (adminResult.rows.length === 0 || adminResult.rows[0].role !== "admin") {
    const error = new Error("Only group admins can add members");
    error.statusCode = 403;
    throw error;
  }

  // Find the user being added
  const userResult = await pool.query(
    `SELECT id, name, email
     FROM users
     WHERE email = $1`,
    [normalizedEmail]
  );

  if (userResult.rows.length === 0) {
    const error = new Error("No registered user found with this email");
    error.statusCode = 404;
    throw error;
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
      const duplicateError = new Error("This user is already a group member");
      duplicateError.statusCode = 409;
      throw duplicateError;
    }

    throw error;
  }

  return newUser;
};


// Remove a member from a group
export const removeGroupMember = async (
  groupId,
  targetUserId,
  requestingUserId
) => {
  // Only an admin can remove members
  const adminResult = await pool.query(
    `SELECT role
     FROM group_members
     WHERE group_id = $1 AND user_id = $2`,
    [groupId, requestingUserId]
  );

  if (adminResult.rows.length === 0 || adminResult.rows[0].role !== "admin") {
    const error = new Error("Only group admins can remove members");
    error.statusCode = 403;
    throw error;
  }

  if (targetUserId === requestingUserId) {
    const error = new Error("An admin cannot remove themselves");
    error.statusCode = 400;
    throw error;
  }

  // Preserve financial history: members with existing financial
  // records cannot be removed in this initial implementation.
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
    const error = new Error(
      "This member has financial history and cannot be removed yet"
    );
    error.statusCode = 409;
    throw error;
  }

  const result = await pool.query(
    `DELETE FROM group_members
     WHERE group_id = $1 AND user_id = $2
     RETURNING user_id`,
    [groupId, targetUserId]
  );

  if (result.rowCount === 0) {
    const error = new Error("Group member not found");
    error.statusCode = 404;
    throw error;
  }

  return { userId: targetUserId };
};
