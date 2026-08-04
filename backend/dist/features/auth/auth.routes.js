import { Router } from 'express';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import { requireAuth } from '../../shared/middleware/auth';
import { login, logout, me } from './auth.controller';
const router = Router();
router.post('/login', asyncHandler(login));
router.post('/logout', asyncHandler(logout));
router.get('/me', requireAuth, asyncHandler(me));
export default router;
//# sourceMappingURL=auth.routes.js.map