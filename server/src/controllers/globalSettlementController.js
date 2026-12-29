
import {
  getGlobalSettlementData,
} from "../services/globalSettlementService.js";

export const getGlobalSettlements = async (req, res, next) => {
  try {
    const data = await getGlobalSettlementData(req.user.id);

    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
};
