
import express from "express";
import authenticateToken from "../middleware/authMiddleware.js";
import {
  getGlobalSettlements,
} from "../controllers/globalSettlementController.js";

const router = express.Router();

router.use(authenticateToken);

router.get("/", getGlobalSettlements);

export default router;
