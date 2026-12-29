import express from "express";
import authenticateToken from "../middleware/authMiddleware.js";

import {
  getExpenses,
} from "../controllers/globalExpenseController.js";

const router = express.Router();

router.use(authenticateToken);

router.get("/", getExpenses);

export default router;