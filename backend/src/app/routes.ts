import { Router } from 'express';
import { requireAuth } from '../shared/middleware/auth';

import authRoutes from '../features/auth/auth.routes';
import clientsRoutes from '../features/clients/clients.routes';
import leadsRoutes from '../features/leads/leads.routes';
import dealsRoutes from '../features/deals/deals.routes';
import dashboardRoutes from '../features/dashboard/dashboard.routes';
import stickyNotesRoutes from '../features/sticky-notes/stickyNotes.routes';
import contractsRoutes from '../features/contracts/contracts.routes';
import projectsRoutes from '../features/projects/projects.routes';
import tasksRoutes from '../features/tasks/tasks.routes';
import proposalsRoutes from '../features/proposals/proposals.routes';
import estimatesRoutes from '../features/estimates/estimates.routes';
import invoicesRoutes from '../features/invoices/invoices.routes';
import paymentsRoutes from '../features/payments/payments.routes';
import expensesRoutes from '../features/expenses/expenses.routes';
import bankAccountsRoutes from '../features/bank-accounts/bankAccounts.routes';
import creditNotesRoutes from '../features/credit-notes/creditNotes.routes';
import eventsRoutes from '../features/events/events.routes';
import reportsRoutes from '../features/reports/reports.routes';
import settingsRoutes from '../features/settings/settings.routes';
import productsRoutes from '../features/products/products.routes';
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
router.use('/projects', projectsRoutes);
router.use('/tasks', tasksRoutes);
router.use('/proposals', proposalsRoutes);
router.use('/estimates', estimatesRoutes);
router.use('/invoices', invoicesRoutes);
router.use('/payments', paymentsRoutes);
router.use('/expenses', expensesRoutes);
router.use('/bank-accounts', bankAccountsRoutes);
router.use('/credit-notes', creditNotesRoutes);
router.use('/events', eventsRoutes);
router.use('/reports', reportsRoutes);
router.use('/settings', settingsRoutes);
router.use('/products', productsRoutes);
router.use('/sticky-notes', stickyNotesRoutes);
router.use(lookupsRoutes);

export default router;
