
import express from "express";

import authenticateToken from "../middleware/authMiddleware.js";
import { getGroupBalances } from "../controllers/balanceController.js";

const router = express.Router({ mergeParams: true });

// All balance endpoints require authentication
router.use(authenticateToken);

router.get("/", getGroupBalances);

export default router;
