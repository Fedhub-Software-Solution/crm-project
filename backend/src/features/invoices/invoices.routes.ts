import { Router } from 'express';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import {
  getInvoices,
  getInvoice,
  createInvoice,
  updateInvoice,
  deleteInvoice,
  getNextInvoiceNumber,
  sendInvoice,
  duplicateInvoice,
  updateShippingAddress,
  uploadInvoiceFile,
} from './invoices.controller';

const router = Router();

router.get('/next-number', asyncHandler(getNextInvoiceNumber));
router.get('/', asyncHandler(getInvoices));
router.post('/', asyncHandler(createInvoice));

router.post('/:id/send', asyncHandler(sendInvoice));
router.post('/:id/duplicate', asyncHandler(duplicateInvoice));
router.patch('/:id/shipping-address', asyncHandler(updateShippingAddress));
router.patch('/:id/upload', asyncHandler(uploadInvoiceFile));

router.get('/:id', asyncHandler(getInvoice));
router.put('/:id', asyncHandler(updateInvoice));
router.delete('/:id', asyncHandler(deleteInvoice));

export default router;
