import {
  getGlobalExpenses,
} from "../services/globalExpenseService.js";

export const getExpenses = async (req, res, next) => {
  try {
    const expenses = await getGlobalExpenses(req.user.id);

    return res.status(200).json({
      success: true,
      count: expenses.length,
      data: expenses,
    });
  } catch (error) {
    next(error);
  }
};