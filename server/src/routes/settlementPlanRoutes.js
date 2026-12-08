
import express from "express";
import authenticateToken from "../middleware/authMiddleware.js";
import { getSettlementPlan } from "../controllers/settlementPlanController.js";

const router = express.Router({ mergeParams: true });

router.use(authenticateToken);

router.get("/", getSettlementPlan);

export default router;
