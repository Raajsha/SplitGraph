import express from "express";

import authenticateToken from "../middleware/authMiddleware.js";

import {
  getSettlementPlanController,
  getSettlementsController,
  createSettlementController,
} from "../controllers/settlementController.js";

const router = express.Router({ mergeParams: true });

router.use(authenticateToken);

router.get("/plan", getSettlementPlanController);
router.get("/", getSettlementsController);
router.post("/", createSettlementController);

export default router;