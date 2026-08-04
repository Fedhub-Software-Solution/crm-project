import { Router } from 'express';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import {
  getPayments,
  getPayment,
  createPayment,
  updatePayment,
  deletePayment,
  createBulkPayments,
} from './payments.controller';

const router = Router();

router.get('/', asyncHandler(getPayments));
router.post('/', asyncHandler(createPayment));
router.post('/bulk', asyncHandler(createBulkPayments));
router.get('/:id', asyncHandler(getPayment));
router.put('/:id', asyncHandler(updatePayment));
router.delete('/:id', asyncHandler(deletePayment));

export default router;
