
import {
  getDashboardData,
  getDashboardSpending,
  getDashboardSpendingYears,
} from "../services/dashboardService.js";

export const getDashboard = async (req, res, next) => {
  try {
    const dashboard = await getDashboardData(req.user.id);

    return res.status(200).json({
      success: true,
      data: dashboard,
    });
  } catch (error) {
    next(error);
  }
};

export const getSpendingYears = async (req, res, next) => {
  try {
    const years = await getDashboardSpendingYears(req.user.id);

    return res.status(200).json({
      success: true,
      data: { years },
    });
  } catch (error) {
    next(error);
  }
};

export const getSpending = async (req, res, next) => {
  try {
    const months = Array.isArray(req.query.months)
      ? req.query.months
      : req.query.months
        ? [req.query.months]
        : [];

    const validMonths =
      months.length > 0 &&
      months.length <= 12 &&
      months.every((month) =>
        /^\d{4}-(0[1-9]|1[0-2])$/.test(month)
      ) &&
      new Set(months).size === months.length &&
      new Set(months.map((month) => month.slice(0, 4))).size === 1;

    if (!validMonths) {
      return res.status(400).json({
        success: false,
        message:
          "Please provide between 1 and 12 unique months from the same year.",
      });
    }

    const spending = await getDashboardSpending(
      req.user.id,
      months
    );

    return res.status(200).json({
      success: true,
      data: spending,
    });
  } catch (error) {
    next(error);
  }
};
