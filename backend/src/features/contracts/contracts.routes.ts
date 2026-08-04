import { Router } from 'express';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import {
  getContracts,
  getContract,
  createContract,
  updateContract,
  deleteContract,
  copyContract,
  signContract,
  getContractTypes,
  createContractType,
  getNextContractNumber,
} from './contracts.controller';
import {
  getContractDiscussions,
  createContractDiscussion,
  updateContractDiscussion,
  deleteContractDiscussion,
  getContractFiles,
  createContractFile,
  deleteContractFile,
  getContractRenewals,
  createContractRenewal,
  deleteContractRenewal,
} from './contractTabs.controller';

const router = Router();

router.get('/next-number', asyncHandler(getNextContractNumber));
router.get('/types', asyncHandler(getContractTypes));
router.post('/types', asyncHandler(createContractType));

router.get('/', asyncHandler(getContracts));
router.post('/', asyncHandler(createContract));

router.post('/:id/copy', asyncHandler(copyContract));
router.patch('/:id/sign', asyncHandler(signContract));

router.get('/:id/discussions', asyncHandler(getContractDiscussions));
router.post('/:id/discussions', asyncHandler(createContractDiscussion));
router.put('/:id/discussions/:discussionId', asyncHandler(updateContractDiscussion));
router.delete('/:id/discussions/:discussionId', asyncHandler(deleteContractDiscussion));

router.get('/:id/files', asyncHandler(getContractFiles));
router.post('/:id/files', asyncHandler(createContractFile));
router.delete('/:id/files/:fileId', asyncHandler(deleteContractFile));

router.get('/:id/renewals', asyncHandler(getContractRenewals));
router.post('/:id/renewals', asyncHandler(createContractRenewal));
router.delete('/:id/renewals/:renewalId', asyncHandler(deleteContractRenewal));

router.get('/:id', asyncHandler(getContract));
router.put('/:id', asyncHandler(updateContract));
router.delete('/:id', asyncHandler(deleteContract));

export default router;
