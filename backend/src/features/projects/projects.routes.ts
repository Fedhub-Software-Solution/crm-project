import { Router } from 'express';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import {
  getProjects,
  getProject,
  createProject,
  updateProject,
  deleteProject,
  duplicateProject,
  pinProject,
  archiveProject,
  getProjectCategories,
  createProjectCategory,
  getProjectLabels,
  createProjectLabel,
  getProjectDepartments,
} from './projects.controller';
import {
  getProjectOverview,
  getProjectMembers,
  addProjectMembers,
  updateProjectMember,
  deleteProjectMember,
  getProjectFiles,
  createProjectFile,
  deleteProjectFile,
  getProjectMilestones,
  createProjectMilestone,
  updateProjectMilestone,
  deleteProjectMilestone,
  getProjectTaskStatuses,
  createProjectTaskStatus,
  getProjectTasks,
  createProjectTask,
  updateProjectTask,
  updateProjectTaskStatus,
  deleteProjectTask,
} from './projectTabs.controller';

const router = Router();

router.get('/categories', asyncHandler(getProjectCategories));
router.post('/categories', asyncHandler(createProjectCategory));
router.get('/labels', asyncHandler(getProjectLabels));
router.post('/labels', asyncHandler(createProjectLabel));
router.get('/departments', asyncHandler(getProjectDepartments));

router.get('/', asyncHandler(getProjects));
router.post('/', asyncHandler(createProject));

router.post('/:id/duplicate', asyncHandler(duplicateProject));
router.patch('/:id/pin', asyncHandler(pinProject));
router.patch('/:id/archive', asyncHandler(archiveProject));

router.get('/:id/overview', asyncHandler(getProjectOverview));

router.get('/:id/members', asyncHandler(getProjectMembers));
router.post('/:id/members', asyncHandler(addProjectMembers));
router.put('/:id/members/:userId', asyncHandler(updateProjectMember));
router.delete('/:id/members/:userId', asyncHandler(deleteProjectMember));

router.get('/:id/files', asyncHandler(getProjectFiles));
router.post('/:id/files', asyncHandler(createProjectFile));
router.delete('/:id/files/:fileId', asyncHandler(deleteProjectFile));

router.get('/:id/milestones', asyncHandler(getProjectMilestones));
router.post('/:id/milestones', asyncHandler(createProjectMilestone));
router.put('/:id/milestones/:milestoneId', asyncHandler(updateProjectMilestone));
router.delete('/:id/milestones/:milestoneId', asyncHandler(deleteProjectMilestone));

router.get('/:id/task-statuses', asyncHandler(getProjectTaskStatuses));
router.post('/:id/task-statuses', asyncHandler(createProjectTaskStatus));

router.get('/:id/tasks', asyncHandler(getProjectTasks));
router.post('/:id/tasks', asyncHandler(createProjectTask));
router.put('/:id/tasks/:taskId', asyncHandler(updateProjectTask));
router.patch('/:id/tasks/:taskId/status', asyncHandler(updateProjectTaskStatus));
router.delete('/:id/tasks/:taskId', asyncHandler(deleteProjectTask));

router.get('/:id', asyncHandler(getProject));
router.put('/:id', asyncHandler(updateProject));
router.delete('/:id', asyncHandler(deleteProject));

export default router;
