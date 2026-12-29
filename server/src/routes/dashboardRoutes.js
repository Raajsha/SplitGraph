
import express from "express";
import authenticateToken from "../middleware/authMiddleware.js";
import { getDashboard } from "../controllers/dashboardController.js";

const router = express.Router();

router.use(authenticateToken);

router.get("/", getDashboard);

export default router;
