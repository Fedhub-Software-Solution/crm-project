import { Router } from 'express';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import {
  getTasks,
  getTask,
  createTask,
  updateTask,
  deleteTask,
  duplicateTask,
  pinTask,
  updateTaskStatus,
  getTaskStatuses,
  getTaskCategories,
  createTaskCategory,
} from './tasks.controller';
import {
  getTaskFiles,
  createTaskFile,
  deleteTaskFile,
  getSubTasks,
  createSubTask,
  deleteSubTask,
  getTaskComments,
  createTaskComment,
  deleteTaskComment,
  getTaskNotes,
  createTaskNote,
  deleteTaskNote,
  getTaskTimesheets,
  startTaskTimer,
  stopTaskTimer,
  createTaskTimesheet,
  deleteTaskTimesheet,
  getTaskHistory,
  markTaskComplete,
  markTaskIncomplete,
} from './taskTabs.controller';

const router = Router();

router.get('/statuses', asyncHandler(getTaskStatuses));
router.get('/categories', asyncHandler(getTaskCategories));
router.post('/categories', asyncHandler(createTaskCategory));

router.get('/', asyncHandler(getTasks));
router.post('/', asyncHandler(createTask));

router.post('/:id/duplicate', asyncHandler(duplicateTask));
router.patch('/:id/pin', asyncHandler(pinTask));
router.patch('/:id/status', asyncHandler(updateTaskStatus));
router.patch('/:id/complete', asyncHandler(markTaskComplete));
router.patch('/:id/incomplete', asyncHandler(markTaskIncomplete));

router.get('/:id/files', asyncHandler(getTaskFiles));
router.post('/:id/files', asyncHandler(createTaskFile));
router.delete('/:id/files/:fileId', asyncHandler(deleteTaskFile));

router.get('/:id/subtasks', asyncHandler(getSubTasks));
router.post('/:id/subtasks', asyncHandler(createSubTask));
router.delete('/:id/subtasks/:subTaskId', asyncHandler(deleteSubTask));

router.get('/:id/comments', asyncHandler(getTaskComments));
router.post('/:id/comments', asyncHandler(createTaskComment));
router.delete('/:id/comments/:commentId', asyncHandler(deleteTaskComment));

router.get('/:id/notes', asyncHandler(getTaskNotes));
router.post('/:id/notes', asyncHandler(createTaskNote));
router.delete('/:id/notes/:noteId', asyncHandler(deleteTaskNote));

router.get('/:id/timesheets', asyncHandler(getTaskTimesheets));
router.post('/:id/timesheets/start', asyncHandler(startTaskTimer));
router.post('/:id/timesheets/stop', asyncHandler(stopTaskTimer));
router.post('/:id/timesheets', asyncHandler(createTaskTimesheet));
router.delete('/:id/timesheets/:timesheetId', asyncHandler(deleteTaskTimesheet));

router.get('/:id/history', asyncHandler(getTaskHistory));

router.get('/:id', asyncHandler(getTask));
router.put('/:id', asyncHandler(updateTask));
router.delete('/:id', asyncHandler(deleteTask));

export default router;
