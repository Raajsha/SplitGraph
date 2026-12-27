import express from "express";

import authenticateToken from "../middleware/authMiddleware.js";

import { createGroup, getGroups, getGroup, getBalances, addMember, removeMember, leaveGroupController, deleteGroupController} from "../controllers/groupController.js";

const router = express.Router();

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

router.delete("/:groupId/leave", leaveGroupController);
router.delete("/:groupId", deleteGroupController);

export default router;