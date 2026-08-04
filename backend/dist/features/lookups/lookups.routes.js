import { Router } from 'express';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import { getUsers, getLeadSources, createLeadSource, getDealCategories, createDealCategory, getPipelines, getStages, getClientCategories, createClientCategory, getClientSubCategories, createClientSubCategory, } from './lookups.controller';
const router = Router();
router.get('/users', asyncHandler(getUsers));
router.get('/lead-sources', asyncHandler(getLeadSources));
router.post('/lead-sources', asyncHandler(createLeadSource));
router.get('/deal-categories', asyncHandler(getDealCategories));
router.post('/deal-categories', asyncHandler(createDealCategory));
router.get('/client-categories', asyncHandler(getClientCategories));
router.post('/client-categories', asyncHandler(createClientCategory));
router.get('/client-sub-categories', asyncHandler(getClientSubCategories));
router.post('/client-sub-categories', asyncHandler(createClientSubCategory));
router.get('/pipelines', asyncHandler(getPipelines));
router.get('/stages', asyncHandler(getStages));
export default router;
//# sourceMappingURL=lookups.routes.js.map