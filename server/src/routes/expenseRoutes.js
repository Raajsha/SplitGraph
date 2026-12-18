
import express from "express";

import authenticateToken from "../middleware/authMiddleware.js";

import {
  createExpense,
  getExpenses,
  getExpense,
  updateExpense,
  deleteExpense,
} from "../controllers/expenseController.js";

const router = express.Router({ mergeParams: true });

// All expense endpoints require authentication.
router.use(authenticateToken);

router.post("/", createExpense);
router.get("/", getExpenses);
router.get("/:expenseId", getExpense);
router.patch("/:expenseId", updateExpense);
router.delete("/:expenseId", deleteExpense);

export default router;
