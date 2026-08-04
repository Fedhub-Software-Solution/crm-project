import { Router } from 'express';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import {
  getBankAccounts,
  getBankAccount,
  createBankAccount,
  updateBankAccount,
  updateBankAccountStatus,
  deleteBankAccount,
  depositToAccount,
  withdrawFromAccount,
  transferBetweenAccounts,
  deleteBankTransaction,
} from './bankAccounts.controller';

const router = Router();

router.get('/', asyncHandler(getBankAccounts));
router.post('/', asyncHandler(createBankAccount));
router.get('/:id', asyncHandler(getBankAccount));
router.put('/:id', asyncHandler(updateBankAccount));
router.patch('/:id/status', asyncHandler(updateBankAccountStatus));
router.delete('/:id', asyncHandler(deleteBankAccount));

router.post('/:id/deposit', asyncHandler(depositToAccount));
router.post('/:id/withdraw', asyncHandler(withdrawFromAccount));
router.post('/:id/transfer', asyncHandler(transferBetweenAccounts));
router.delete('/:id/transactions/:txnId', asyncHandler(deleteBankTransaction));

export default router;
