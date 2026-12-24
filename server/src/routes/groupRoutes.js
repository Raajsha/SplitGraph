
import express from "express";

import authenticateToken from "../middleware/authMiddleware.js";

import {
  createGroup,
  getGroups,
  getGroup,
  getBalances,
  addMember,
  removeMember,
} from "../controllers/groupController.js";

const router = express.Router();

// All group endpoints require authentication.
router.use(authenticateToken);

router.post("/", createGroup);
router.get("/", getGroups);

router.get("/:groupId/balances", getBalances);
router.get("/:groupId", getGroup);

router.post("/:groupId/members", addMember);

router.delete(
  "/:groupId/members/:userId",
  removeMember
);

export default router;
