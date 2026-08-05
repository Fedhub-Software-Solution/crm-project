import { Router } from 'express';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import {
  getInvoices,
  getInvoice,
  createInvoice,
  updateInvoice,
  deleteInvoice,
  getNextInvoiceNumber,
  getTimelogPreview,
  sendInvoice,
  duplicateInvoice,
  updateShippingAddress,
  uploadInvoiceFile,
} from './invoices.controller';
import {
  getRecurringInvoices,
  getRecurringInvoice,
  createRecurringInvoice,
  updateRecurringInvoice,
  deleteRecurringInvoice,
  stopRecurringInvoice,
} from './recurringInvoices.controller';

const router = Router();

router.get('/next-number', asyncHandler(getNextInvoiceNumber));
router.get('/timelog-preview', asyncHandler(getTimelogPreview));

router.get('/recurring', asyncHandler(getRecurringInvoices));
router.post('/recurring', asyncHandler(createRecurringInvoice));
router.get('/recurring/:id', asyncHandler(getRecurringInvoice));
router.put('/recurring/:id', asyncHandler(updateRecurringInvoice));
router.delete('/recurring/:id', asyncHandler(deleteRecurringInvoice));
router.post('/recurring/:id/stop', asyncHandler(stopRecurringInvoice));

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
