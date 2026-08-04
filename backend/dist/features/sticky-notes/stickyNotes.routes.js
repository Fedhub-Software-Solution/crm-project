import { Router } from 'express';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import { getNotes, getNote, createNote, updateNote, deleteNote } from './stickyNotes.controller';
const router = Router();
router.get('/', asyncHandler(getNotes));
router.get('/:id', asyncHandler(getNote));
router.post('/', asyncHandler(createNote));
router.put('/:id', asyncHandler(updateNote));
router.delete('/:id', asyncHandler(deleteNote));
export default router;
//# sourceMappingURL=stickyNotes.routes.js.map