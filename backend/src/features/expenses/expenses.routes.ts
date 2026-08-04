import { Router } from 'express';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import {
  getExpenses,
  getExpense,
  createExpense,
  updateExpense,
  updateExpenseStatus,
  deleteExpense,
  getExpenseCategories,
  createExpenseCategory,
} from './expenses.controller';

const router = Router();

router.get('/categories', asyncHandler(getExpenseCategories));
router.post('/categories', asyncHandler(createExpenseCategory));

router.get('/', asyncHandler(getExpenses));
router.post('/', asyncHandler(createExpense));
router.get('/:id', asyncHandler(getExpense));
router.put('/:id', asyncHandler(updateExpense));
router.patch('/:id/status', asyncHandler(updateExpenseStatus));
router.delete('/:id', asyncHandler(deleteExpense));

export default router;
