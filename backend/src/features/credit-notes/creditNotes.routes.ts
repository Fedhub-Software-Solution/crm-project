import { Router } from 'express';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import {
  getCreditNotes,
  getCreditNote,
  createCreditNote,
  updateCreditNote,
  deleteCreditNote,
  getNextCreditNoteNumber,
} from './creditNotes.controller';

const router = Router();

router.get('/next-number', asyncHandler(getNextCreditNoteNumber));
router.get('/', asyncHandler(getCreditNotes));
router.post('/', asyncHandler(createCreditNote));
router.get('/:id', asyncHandler(getCreditNote));
router.put('/:id', asyncHandler(updateCreditNote));
router.delete('/:id', asyncHandler(deleteCreditNote));

export default router;
