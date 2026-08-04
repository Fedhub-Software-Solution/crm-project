import { Router } from 'express';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import {
  getDeals,
  getDeal,
  createDeal,
  updateDeal,
  updateDealStage,
  deleteDeal,
} from './deals.controller';
import {
  getDealFiles,
  createDealFile,
  deleteDealFile,
  getDealFollowUps,
  getDealFollowUp,
  createDealFollowUp,
  updateDealFollowUp,
  deleteDealFollowUp,
  getDealProposals,
  getDealProposal,
  createDealProposal,
  updateDealProposal,
  deleteDealProposal,
  getDealNotes,
  getDealNote,
  createDealNote,
  updateDealNote,
  deleteDealNote,
  getDealHistory,
} from './dealTabs.controller';

const router = Router();

router.get('/', asyncHandler(getDeals));
router.post('/', asyncHandler(createDeal));

// Nested tab routes (must be before /:id)
router.get('/:id/files', asyncHandler(getDealFiles));
router.post('/:id/files', asyncHandler(createDealFile));
router.delete('/:id/files/:fileId', asyncHandler(deleteDealFile));

router.get('/:id/follow-ups', asyncHandler(getDealFollowUps));
router.post('/:id/follow-ups', asyncHandler(createDealFollowUp));
router.get('/:id/follow-ups/:followUpId', asyncHandler(getDealFollowUp));
router.put('/:id/follow-ups/:followUpId', asyncHandler(updateDealFollowUp));
router.delete('/:id/follow-ups/:followUpId', asyncHandler(deleteDealFollowUp));

router.get('/:id/proposals', asyncHandler(getDealProposals));
router.post('/:id/proposals', asyncHandler(createDealProposal));
router.get('/:id/proposals/:proposalId', asyncHandler(getDealProposal));
router.put('/:id/proposals/:proposalId', asyncHandler(updateDealProposal));
router.delete('/:id/proposals/:proposalId', asyncHandler(deleteDealProposal));

router.get('/:id/notes', asyncHandler(getDealNotes));
router.post('/:id/notes', asyncHandler(createDealNote));
router.get('/:id/notes/:noteId', asyncHandler(getDealNote));
router.put('/:id/notes/:noteId', asyncHandler(updateDealNote));
router.delete('/:id/notes/:noteId', asyncHandler(deleteDealNote));

router.get('/:id/history', asyncHandler(getDealHistory));

router.get('/:id', asyncHandler(getDeal));
router.put('/:id', asyncHandler(updateDeal));
router.patch('/:id/stage', asyncHandler(updateDealStage));
router.delete('/:id', asyncHandler(deleteDeal));

export default router;
