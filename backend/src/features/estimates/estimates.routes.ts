import { Router } from 'express';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import {
  getEstimates,
  getEstimate,
  createEstimate,
  updateEstimate,
  deleteEstimate,
  getNextEstimateNumber,
  sendEstimate,
  duplicateEstimate,
  createInvoiceFromEstimate,
  cancelEstimate,
} from './estimates.controller';

const router = Router();

router.get('/next-number', asyncHandler(getNextEstimateNumber));
router.get('/', asyncHandler(getEstimates));
router.post('/', asyncHandler(createEstimate));

router.post('/:id/send', asyncHandler(sendEstimate));
router.post('/:id/duplicate', asyncHandler(duplicateEstimate));
router.post('/:id/create-invoice', asyncHandler(createInvoiceFromEstimate));
router.patch('/:id/cancel', asyncHandler(cancelEstimate));

router.get('/:id', asyncHandler(getEstimate));
router.put('/:id', asyncHandler(updateEstimate));
router.delete('/:id', asyncHandler(deleteEstimate));

export default router;
