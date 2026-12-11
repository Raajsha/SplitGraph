
import { z } from "zod";
import { recordSettlement, getGroupSettlementHistory } from "../services/settlementService.js";

const uuidSchema = z.string().uuid();

const settlementSchema = z.object({
  fromUserId: uuidSchema,
  toUserId: uuidSchema,

  // Use a string to preserve exact BIGINT precision.
  amountMinor: z
    .string()
    .regex(/^[1-9]\d*$/, "Amount must be a positive integer"),

  currency: z
    .string()
    .regex(/^[A-Za-z]{3}$/, "Currency must be a 3-letter code")
    .default("INR"),
});

export const createSettlement = async (req, res, next) => {
  try {
    const groupValidation = uuidSchema.safeParse(req.params.groupId);

    if (!groupValidation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid group ID",
      });
    }

    const bodyValidation = settlementSchema.safeParse(req.body);

    if (!bodyValidation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid settlement data",
        errors: bodyValidation.error.issues,
      });
    }

    const settlement = await recordSettlement(
      groupValidation.data,
      req.user.id,
      bodyValidation.data
    );

    return res.status(201).json({
      success: true,
      message: "Settlement recorded successfully",
      data: settlement,
    });
  } catch (error) {
    next(error);
  }
};


export const getSettlementHistory = async (req, res, next) => {
  try {
    const groupValidation = uuidSchema.safeParse(req.params.groupId);

    if (!groupValidation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid group ID",
      });
    }

    const settlements = await getGroupSettlementHistory(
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
