
import { z } from "zod";
import { calculateGroupBalances } from "../services/balanceService.js";

const uuidSchema = z.string().uuid();

// GET /api/groups/:groupId/balances
export const getGroupBalances = async (req, res, next) => {
  try {
    const validation = uuidSchema.safeParse(req.params.groupId);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid group ID",
      });
    }

    const balances = await calculateGroupBalances(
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
