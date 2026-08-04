import { Router } from 'express';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import { getFinanceReport, getExpenseReport, getDealReport } from './reports.controller';

const router = Router();

router.get('/finance', asyncHandler(getFinanceReport));
router.get('/expenses', asyncHandler(getExpenseReport));
router.get('/deals', asyncHandler(getDealReport));

export default router;
