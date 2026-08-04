import { Router } from 'express';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import { getContracts, getContract, createContract, updateContract, deleteContract, copyContract, signContract, getContractTypes, createContractType, getNextContractNumber, } from './contracts.controller';
const router = Router();
router.get('/next-number', asyncHandler(getNextContractNumber));
router.get('/types', asyncHandler(getContractTypes));
router.post('/types', asyncHandler(createContractType));
router.get('/', asyncHandler(getContracts));
router.post('/', asyncHandler(createContract));
router.post('/:id/copy', asyncHandler(copyContract));
router.patch('/:id/sign', asyncHandler(signContract));
router.get('/:id', asyncHandler(getContract));
router.put('/:id', asyncHandler(updateContract));
router.delete('/:id', asyncHandler(deleteContract));
export default router;
//# sourceMappingURL=contracts.routes.js.map