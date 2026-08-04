import { Router } from 'express';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import { getLeads, getLead, createLead, updateLead, deleteLead, convertLeadToClient, getLeadNotes, getLeadNote, createLeadNote, updateLeadNote, deleteLeadNote, } from './leads.controller';
const router = Router();
router.get('/', asyncHandler(getLeads));
router.post('/', asyncHandler(createLead));
// Nested note routes must be registered before bare `/:id` handlers.
router.get('/:id/notes', asyncHandler(getLeadNotes));
router.post('/:id/notes', asyncHandler(createLeadNote));
router.get('/:id/notes/:noteId', asyncHandler(getLeadNote));
router.put('/:id/notes/:noteId', asyncHandler(updateLeadNote));
router.delete('/:id/notes/:noteId', asyncHandler(deleteLeadNote));
router.post('/:id/convert-to-client', asyncHandler(convertLeadToClient));
router.get('/:id', asyncHandler(getLead));
router.put('/:id', asyncHandler(updateLead));
router.delete('/:id', asyncHandler(deleteLead));
export default router;
//# sourceMappingURL=leads.routes.js.map