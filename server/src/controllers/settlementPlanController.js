
import { z } from "zod";
import { generateSettlementPlan } from "../services/settlementPlanService.js";

const uuidSchema = z.string().uuid();

export const getSettlementPlan = async (req, res, next) => {
  try {
    const validation = uuidSchema.safeParse(req.params.groupId);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid group ID",
      });
    }

    const plan = await generateSettlementPlan(
      validation.data,
      req.user.id
    );

    return res.status(200).json({
      success: true,
      data: plan,
    });
  } catch (error) {
    next(error);
  }
};
