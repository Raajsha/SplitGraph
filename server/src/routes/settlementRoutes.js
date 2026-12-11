import express from 'express';
import authenticateToken from '../middleware/authMiddleware.js';
import { createSettlement, getSettlementHistory } from '../controllers/settlementController.js';

const router = express.Router({mergerParams: true}); 

router.use(authenticateToken);

router.post('/', createSettlement);

router.get('/', getSettlementHistory);

export default router;