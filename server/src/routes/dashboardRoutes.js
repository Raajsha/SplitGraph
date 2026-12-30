
import express from "express";
import authenticateToken from "../middleware/authMiddleware.js";

import {
  getDashboard,
  getSpending,
  getSpendingYears,
} from "../controllers/dashboardController.js";

const router = express.Router();

router.use(authenticateToken);

router.get("/spending/years", getSpendingYears);
router.get("/spending", getSpending);
router.get("/", getDashboard);

export default router;
