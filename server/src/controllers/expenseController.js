
import { z } from "zod";

import {
  createExpense as createExpenseService,
  getGroupExpenses,
  getExpenseDetails,
} from "../services/expenseService.js";

const uuidSchema = z.string().uuid();

const amountSchema = z.number()
  .int()
  .positive()
  .safe();

const currencySchema = z.string()
  .regex(/^[A-Za-z]{3}$/);

// Common expense fields
const commonFields = {
  description: z.string().trim().min(2).max(255),
  amountMinor: amountSchema,
  currency: currencySchema.default("INR"),
  paidBy: uuidSchema,
};

// Equal splitting request
const equalSplitSchema = z.object({
  ...commonFields,
  splitType: z.literal("equal"),
  participantIds: z.array(uuidSchema).min(1).max(100),
});

// Unequal splitting request
const unequalSplitSchema = z.object({
  ...commonFields,
  splitType: z.literal("unequal"),
  splits: z.array(
    z.object({
      userId: uuidSchema,
      amountMinor: amountSchema,
    })
  ).min(1).max(100),
});

const createExpenseSchema = z.discriminatedUnion("splitType", [
  equalSplitSchema,
  unequalSplitSchema,
]);


// POST /api/groups/:groupId/expenses
export const createExpense = async (req, res, next) => {
  try {
    const groupValidation = uuidSchema.safeParse(req.params.groupId);

    if (!groupValidation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid group ID",
      });
    }

    const bodyValidation = createExpenseSchema.safeParse(req.body);

    if (!bodyValidation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid expense details",
        errors: bodyValidation.error.issues,
      });
    }

    const expense = await createExpenseService(
      groupValidation.data,
      req.user.id,
      bodyValidation.data
    );

    return res.status(201).json({
      success: true,
      message: "Expense created successfully",
      data: expense,
    });
  } catch (error) {
    next(error);
  }
};


// GET /api/groups/:groupId/expenses
export const getExpenses = async (req, res, next) => {
  try {
    const groupValidation = uuidSchema.safeParse(req.params.groupId);

    if (!groupValidation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid group ID",
      });
    }

    const expenses = await getGroupExpenses(
      groupValidation.data,
      req.user.id
    );

    return res.status(200).json({
      success: true,
      count: expenses.length,
      data: expenses,
    });
  } catch (error) {
    next(error);
  }
};


// GET /api/groups/:groupId/expenses/:expenseId
export const getExpense = async (req, res, next) => {
  try {
    const groupValidation = uuidSchema.safeParse(req.params.groupId);
    const expenseValidation = uuidSchema.safeParse(req.params.expenseId);

    if (!groupValidation.success || !expenseValidation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid group ID or expense ID",
      });
    }

    const expense = await getExpenseDetails(
      groupValidation.data,
      expenseValidation.data,
      req.user.id
    );

    return res.status(200).json({
      success: true,
      data: expense,
    });
  } catch (error) {
    next(error);
  }
};
