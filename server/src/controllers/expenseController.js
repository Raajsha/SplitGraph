
import { z } from "zod";

import {
  createExpense as createExpenseService,
  getGroupExpenses,
  getExpenseDetails,
  updateExpense as updateExpenseService,
  deleteExpense as deleteExpenseService,
} from "../services/expenseService.js";

import { emitGroupUpdate } from "../sockets/socket.js";

const uuidSchema = z.string().uuid();

const amountSchema = z.number()
  .int()
  .positive()
  .safe();

const currencySchema = z.string()
  .regex(/^[A-Za-z]{3}$/);

const manualFxRateSchema = z.string()
  .trim()
  .regex(/^\d+(\.\d+)?$/, "Enter a valid positive exchange rate")
  .optional();

const categorySchema = z.enum([
  "Food",
  "Groceries",
  "Transport",
  "Accommodation",
  "Shopping",
  "Entertainment",
  "Utilities",
  "Health",
  "Other",
]);

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const commonFields = {
  description: z.string().trim().min(2).max(255),
  amountMinor: amountSchema,
  currency: currencySchema.default("INR"),
  paidBy: uuidSchema,
  category: categorySchema.default("Other"),
  manualFxRate: manualFxRateSchema,
};

const equalSplitSchema = z.object({
  ...commonFields,
  splitType: z.literal("equal"),
  participantIds: z.array(uuidSchema).min(1).max(100),
});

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

const patchExpenseSchema = z.object({
  description: z.string().trim().min(2).max(255).optional(),
  amountMinor: amountSchema.optional(),
  currency: currencySchema.optional(),
  paidBy: uuidSchema.optional(),
  category: categorySchema.optional(),
  manualFxRate: manualFxRateSchema,

  participantIds: z.array(uuidSchema).min(1).max(100).optional(),

  splits: z.array(
    z.object({
      userId: uuidSchema,
      amountMinor: amountSchema,
    })
  ).min(1).max(100).optional(),
})
.strict()
.refine(
  (data) => Object.keys(data).length > 0,
  { message: "At least one field must be provided." }
)
.refine(
  (data) => !(data.participantIds && data.splits),
  { message: "Provide either participantIds or splits, not both." }
);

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

    emitGroupUpdate(groupValidation.data, {
      type: "expense.created",
      expenseId: expense.id,
      actorId: req.user.id,
    });

    return res.status(201).json({
      success: true,
      message: "Expense created successfully",
      data: expense,
    });
  } catch (error) {
    next(error);
  }
};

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

export const updateExpense = async (req, res, next) => {
  try {
    const groupValidation = uuidSchema.safeParse(req.params.groupId);
    const expenseValidation = uuidSchema.safeParse(req.params.expenseId);

    if (!groupValidation.success || !expenseValidation.success) {
      throw createError("Invalid group or expense ID.", 400);
    }

    const bodyValidation = patchExpenseSchema.safeParse(req.body);

    if (!bodyValidation.success) {
      throw createError(
        bodyValidation.error.issues[0].message,
        400
      );
    }

    const expense = await updateExpenseService(
      groupValidation.data,
      expenseValidation.data,
      req.user.id,
      bodyValidation.data
    );

    emitGroupUpdate(groupValidation.data, {
      type: "expense.updated",
      expenseId: expense.id,
      actorId: req.user.id,
    });

    return res.status(200).json({
      success: true,
      message: "Expense updated successfully.",
      data: expense,
    });
  } catch (error) {
    next(error);
  }
};

export const deleteExpense = async (req, res, next) => {
  try {
    const groupValidation = uuidSchema.safeParse(req.params.groupId);
    const expenseValidation = uuidSchema.safeParse(req.params.expenseId);

    if (!groupValidation.success || !expenseValidation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid group ID or expense ID",
      });
    }

    const result = await deleteExpenseService(
      groupValidation.data,
      expenseValidation.data,
      req.user.id
    );

    emitGroupUpdate(groupValidation.data, {
      type: "expense.deleted",
      expenseId: result.id,
      actorId: req.user.id,
    });

    return res.status(200).json({
      success: true,
      message: "Expense deleted successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};
