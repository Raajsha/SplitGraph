import { z } from "zod";

import {
  getSettlementPlan,
  getGroupSettlements,
  createSettlement as createSettlementService,
} from "../services/settlementService.js";

import { emitGroupUpdate } from "../sockets/socket.js";

const uuidSchema = z.string().uuid();

const createSettlementSchema = z.object({
  fromUserId: z.string().uuid(),
  toUserId: z.string().uuid(),
  amountMinor: z.string().regex(/^[1-9]\d*$/),
  currency: z.string().regex(/^[A-Za-z]{3}$/).transform((value) =>
    value.toUpperCase()
  ),
});

// GET /api/groups/:groupId/settlements/plan
export const getSettlementPlanController = async (
  req,
  res,
  next
) => {
  try {
    const groupValidation = uuidSchema.safeParse(
      req.params.groupId
    );

    if (!groupValidation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid group ID",
      });
    }

    const plan = await getSettlementPlan(
      groupValidation.data,
      req.user.id
    );

    return res.status(200).json({
      success: true,
      count: plan.length,
      data: plan,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/groups/:groupId/settlements
export const getSettlementsController = async (
  req,
  res,
  next
) => {
  try {
    const groupValidation = uuidSchema.safeParse(
      req.params.groupId
    );

    if (!groupValidation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid group ID",
      });
    }

    const settlements = await getGroupSettlements(
      groupValidation.data,
      req.user.id
    );

    return res.status(200).json({
      success: true,
      count: settlements.length,
      data: settlements,
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/groups/:groupId/settlements
export const createSettlementController = async (
  req,
  res,
  next
) => {
  try {
    const groupValidation = uuidSchema.safeParse(
      req.params.groupId
    );

    const bodyValidation = createSettlementSchema.safeParse(
      req.body
    );

    if (
      !groupValidation.success ||
      !bodyValidation.success
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid settlement details",
        errors: bodyValidation.success
          ? undefined
          : bodyValidation.error.issues,
      });
    }

    const settlement = await createSettlementService(
      groupValidation.data,
      req.user.id,
      bodyValidation.data
    );

    emitGroupUpdate(groupValidation.data, {
      type: "settlement.created",
      settlementId: settlement.id,
      actorId: req.user.id,
    });

    return res.status(201).json({
      success: true,
      message: "Settlement recorded successfully",
      data: settlement,
    });
  } catch (error) {
    next(error);
  }
};