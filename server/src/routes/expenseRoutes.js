
import express from "express";

import authenticateToken from "../middleware/authMiddleware.js";

import {
  createExpense,
  getExpenses,
  getExpense,
} from "../controllers/expenseController.js";

const router = express.Router({ mergeParams: true });

// All expense endpoints require authentication
router.use(authenticateToken);

router.post("/", createExpense);
router.get("/", getExpenses);
router.get("/:expenseId", getExpense);

export default router;
