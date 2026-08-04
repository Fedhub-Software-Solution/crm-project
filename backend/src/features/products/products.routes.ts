import { Router } from 'express';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import {
  getProducts,
  getProduct,
  createProduct,
  updateProduct,
  deleteProduct,
  getProductCategories,
  createProductCategory,
  getProductSubCategories,
  createProductSubCategory,
  getTaxes,
  createTax,
} from './products.controller';

const router = Router();

router.get('/categories', asyncHandler(getProductCategories));
router.post('/categories', asyncHandler(createProductCategory));
router.get('/sub-categories', asyncHandler(getProductSubCategories));
router.post('/sub-categories', asyncHandler(createProductSubCategory));
router.get('/taxes', asyncHandler(getTaxes));
router.post('/taxes', asyncHandler(createTax));

router.get('/', asyncHandler(getProducts));
router.post('/', asyncHandler(createProduct));
router.get('/:id', asyncHandler(getProduct));
router.put('/:id', asyncHandler(updateProduct));
router.delete('/:id', asyncHandler(deleteProduct));

export default router;
