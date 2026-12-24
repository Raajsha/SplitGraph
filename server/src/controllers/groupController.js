
import { z } from "zod";

import {
  createGroup as createGroupService,
  getUserGroups,
  getGroupDetails,
  getGroupBalances,
  addGroupMember,
  removeGroupMember,
} from "../services/groupService.js";

const uuidSchema = z.string().uuid();

const createGroupSchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(1000).optional(),
  baseCurrency: z.string().regex(/^[A-Za-z]{3}$/).default("INR"),
});

const addMemberSchema = z.object({
  email: z.string().trim().email().max(255),
});

// POST /api/groups
export const createGroup = async (req, res, next) => {
  try {
    const validation = createGroupSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid group details",
        errors: validation.error.issues,
      });
    }

    const group = await createGroupService(
      validation.data,
      req.user.id
    );

    return res.status(201).json({
      success: true,
      message: "Group created successfully",
      data: group,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/groups
export const getGroups = async (req, res, next) => {
  try {
    const groups = await getUserGroups(req.user.id);

    return res.status(200).json({
      success: true,
      count: groups.length,
      data: groups,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/groups/:groupId
export const getGroup = async (req, res, next) => {
  try {
    const validation = uuidSchema.safeParse(req.params.groupId);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid group ID",
      });
    }

    const group = await getGroupDetails(
      validation.data,
      req.user.id
    );

    return res.status(200).json({
      success: true,
      data: group,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/groups/:groupId/balances
export const getBalances = async (req, res, next) => {
  try {
    const validation = uuidSchema.safeParse(req.params.groupId);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid group ID",
      });
    }

    const balances = await getGroupBalances(
      validation.data,
      req.user.id
    );

    return res.status(200).json({
      success: true,
      count: balances.length,
      data: balances,
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/groups/:groupId/members
export const addMember = async (req, res, next) => {
  try {
    const groupValidation = uuidSchema.safeParse(req.params.groupId);
    const bodyValidation = addMemberSchema.safeParse(req.body);

    if (!groupValidation.success || !bodyValidation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid group ID or member details",
      });
    }

    const member = await addGroupMember(
      groupValidation.data,
      bodyValidation.data.email,
      req.user.id
    );

    return res.status(201).json({
      success: true,
      message: "Member added successfully",
      data: member,
    });
  } catch (error) {
    next(error);
  }
};

// DELETE /api/groups/:groupId/members/:userId
export const removeMember = async (req, res, next) => {
  try {
    const groupValidation = uuidSchema.safeParse(req.params.groupId);
    const userValidation = uuidSchema.safeParse(req.params.userId);

    if (!groupValidation.success || !userValidation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid group ID or user ID",
      });
    }

    const result = await removeGroupMember(
      groupValidation.data,
      userValidation.data,
      req.user.id
    );

    return res.status(200).json({
      success: true,
      message: "Member removed successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};
