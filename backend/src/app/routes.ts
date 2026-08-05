import { Router } from 'express';
import { requireAuth } from '../shared/middleware/auth';
import { requireRole } from '../shared/middleware/roles';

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
import notificationsRoutes from '../features/notifications/notifications.routes';

const router = Router();
const staff = requireRole('admin', 'manager');

// Auth (login/logout public; /me protected inside auth routes)
router.use('/auth', authRoutes);

router.use(requireAuth);

router.use('/dashboard', dashboardRoutes);
router.use('/clients', staff, clientsRoutes);
router.use('/leads', staff, leadsRoutes);
router.use('/deals', staff, dealsRoutes);
router.use('/contracts', staff, contractsRoutes);
router.use('/projects', staff, projectsRoutes);
router.use('/tasks', tasksRoutes);
router.use('/proposals', staff, proposalsRoutes);
router.use('/estimates', staff, estimatesRoutes);
router.use('/invoices', staff, invoicesRoutes);
router.use('/payments', staff, paymentsRoutes);
router.use('/expenses', expensesRoutes);
router.use('/bank-accounts', staff, bankAccountsRoutes);
router.use('/credit-notes', staff, creditNotesRoutes);
router.use('/events', eventsRoutes);
router.use('/reports', staff, reportsRoutes);
router.use('/settings', settingsRoutes);
router.use('/products', staff, productsRoutes);
router.use('/sticky-notes', stickyNotesRoutes);
router.use('/notifications', notificationsRoutes);
router.use(lookupsRoutes);

export default router;
