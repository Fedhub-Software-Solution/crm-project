import { Router } from 'express';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import {
  getProposals,
  getProposal,
  createProposal,
  updateProposal,
  deleteProposal,
  getNextProposalNumber,
  markProposalSent,
  sendProposal,
  duplicateProposal,
  createInvoiceFromProposal,
} from './proposals.controller';

const router = Router();

router.get('/next-number', asyncHandler(getNextProposalNumber));
router.get('/', asyncHandler(getProposals));
router.post('/', asyncHandler(createProposal));

router.post('/:id/send', asyncHandler(sendProposal));
router.patch('/:id/mark-sent', asyncHandler(markProposalSent));
router.post('/:id/duplicate', asyncHandler(duplicateProposal));
router.post('/:id/create-invoice', asyncHandler(createInvoiceFromProposal));

router.get('/:id', asyncHandler(getProposal));
router.put('/:id', asyncHandler(updateProposal));
router.delete('/:id', asyncHandler(deleteProposal));

export default router;
