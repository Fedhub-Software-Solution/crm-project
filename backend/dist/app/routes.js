import { Router } from 'express';
import { requireAuth } from '../shared/middleware/auth';
import authRoutes from '../features/auth/auth.routes';
import clientsRoutes from '../features/clients/clients.routes';
import leadsRoutes from '../features/leads/leads.routes';
import dealsRoutes from '../features/deals/deals.routes';
import dashboardRoutes from '../features/dashboard/dashboard.routes';
import stickyNotesRoutes from '../features/sticky-notes/stickyNotes.routes';
import contractsRoutes from '../features/contracts/contracts.routes';
import lookupsRoutes from '../features/lookups/lookups.routes';
const router = Router();
// Auth (login/logout public; /me protected inside auth routes)
router.use('/auth', authRoutes);
router.use(requireAuth);
router.use('/dashboard', dashboardRoutes);
router.use('/clients', clientsRoutes);
router.use('/leads', leadsRoutes);
router.use('/deals', dealsRoutes);
router.use('/contracts', contractsRoutes);
router.use('/sticky-notes', stickyNotesRoutes);
router.use(lookupsRoutes);
export default router;
//# sourceMappingURL=routes.js.map