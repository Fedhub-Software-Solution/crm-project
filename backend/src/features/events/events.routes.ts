import { Router } from 'express';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import { getEvents, getEvent, createEvent, updateEvent, deleteEvent } from './events.controller';

const router = Router();

router.get('/', asyncHandler(getEvents));
router.post('/', asyncHandler(createEvent));
router.get('/:id', asyncHandler(getEvent));
router.put('/:id', asyncHandler(updateEvent));
router.delete('/:id', asyncHandler(deleteEvent));

export default router;
