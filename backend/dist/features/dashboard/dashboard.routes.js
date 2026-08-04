import { Router } from 'express';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import { getDashboardStats } from './dashboard.controller';
const router = Router();
router.get('/stats', asyncHandler(getDashboardStats));
export default router;
//# sourceMappingURL=dashboard.routes.js.map