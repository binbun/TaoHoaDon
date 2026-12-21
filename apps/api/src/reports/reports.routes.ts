import { Router } from 'express';
import { getDebtReport, getProductSalesReport } from './reports.controller';
import { requireAuth, requireRole } from '../middleware/auth';

const router = Router();

router.use(requireAuth);

router.get('/debt', requireRole(['SUPER_ADMIN', 'ADMIN']), getDebtReport);
router.get('/product-sales', getProductSalesReport);

export default router;
