import { Router } from 'express';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import { getClients, getClient, createClient, updateClient, deleteClient } from './clients.controller';
import {
  getClientStats,
  getClientChartSummary,
  getClientProjects,
  createClientProject,
  updateClientProject,
  deleteClientProject,
  getClientInvoices,
  createClientInvoice,
  deleteClientInvoice,
  getClientEstimates,
  createClientEstimate,
  deleteClientEstimate,
  getClientCreditNotes,
  createClientCreditNote,
  deleteClientCreditNote,
  getClientPayments,
  createClientPayment,
  deleteClientPayment,
  getClientContacts,
  createClientContact,
  updateClientContact,
  deleteClientContact,
  getClientDocuments,
  createClientDocument,
  deleteClientDocument,
  getClientNotes,
  createClientNote,
  updateClientNote,
  deleteClientNote,
  getClientTickets,
  createClientTicket,
  deleteClientTicket,
  getClientOrders,
  createClientOrder,
  deleteClientOrder,
} from './clientTabs.controller';

const router = Router();

router.get('/', asyncHandler(getClients));
router.post('/', asyncHandler(createClient));

router.get('/:id/stats', asyncHandler(getClientStats));
router.get('/:id/chart-summary', asyncHandler(getClientChartSummary));

router.get('/:id/projects', asyncHandler(getClientProjects));
router.post('/:id/projects', asyncHandler(createClientProject));
router.put('/:id/projects/:itemId', asyncHandler(updateClientProject));
router.delete('/:id/projects/:itemId', asyncHandler(deleteClientProject));

router.get('/:id/invoices', asyncHandler(getClientInvoices));
router.post('/:id/invoices', asyncHandler(createClientInvoice));
router.delete('/:id/invoices/:itemId', asyncHandler(deleteClientInvoice));

router.get('/:id/estimates', asyncHandler(getClientEstimates));
router.post('/:id/estimates', asyncHandler(createClientEstimate));
router.delete('/:id/estimates/:itemId', asyncHandler(deleteClientEstimate));

router.get('/:id/credit-notes', asyncHandler(getClientCreditNotes));
router.post('/:id/credit-notes', asyncHandler(createClientCreditNote));
router.delete('/:id/credit-notes/:itemId', asyncHandler(deleteClientCreditNote));

router.get('/:id/payments', asyncHandler(getClientPayments));
router.post('/:id/payments', asyncHandler(createClientPayment));
router.delete('/:id/payments/:itemId', asyncHandler(deleteClientPayment));

router.get('/:id/contacts', asyncHandler(getClientContacts));
router.post('/:id/contacts', asyncHandler(createClientContact));
router.put('/:id/contacts/:itemId', asyncHandler(updateClientContact));
router.delete('/:id/contacts/:itemId', asyncHandler(deleteClientContact));

router.get('/:id/documents', asyncHandler(getClientDocuments));
router.post('/:id/documents', asyncHandler(createClientDocument));
router.delete('/:id/documents/:itemId', asyncHandler(deleteClientDocument));

router.get('/:id/notes', asyncHandler(getClientNotes));
router.post('/:id/notes', asyncHandler(createClientNote));
router.put('/:id/notes/:itemId', asyncHandler(updateClientNote));
router.delete('/:id/notes/:itemId', asyncHandler(deleteClientNote));

router.get('/:id/tickets', asyncHandler(getClientTickets));
router.post('/:id/tickets', asyncHandler(createClientTicket));
router.delete('/:id/tickets/:itemId', asyncHandler(deleteClientTicket));

router.get('/:id/orders', asyncHandler(getClientOrders));
router.post('/:id/orders', asyncHandler(createClientOrder));
router.delete('/:id/orders/:itemId', asyncHandler(deleteClientOrder));

router.get('/:id', asyncHandler(getClient));
router.put('/:id', asyncHandler(updateClient));
router.delete('/:id', asyncHandler(deleteClient));

export default router;
