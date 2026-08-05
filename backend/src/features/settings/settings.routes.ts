import { Router } from 'express';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import { requireRole } from '../../shared/middleware/roles';
import {
  getCompanySettings,
  updateCompanySettings,
  getBusinessAddresses,
  getBusinessAddress,
  createBusinessAddress,
  updateBusinessAddress,
  setDefaultBusinessAddress,
  deleteBusinessAddress,
} from './settings.controller';
import {
  getProfile,
  updateProfile,
  getEmergencyContacts,
  createEmergencyContact,
  updateEmergencyContact,
  deleteEmergencyContact,
  getProfileDocuments,
  createProfileDocument,
  deleteProfileDocument,
} from './profile.controller';
import { listUsers, createUser, updateUser } from './users.controller';

const router = Router();

router.get('/company', requireRole('admin', 'manager'), asyncHandler(getCompanySettings));
router.put('/company', requireRole('admin'), asyncHandler(updateCompanySettings));

router.get('/addresses', requireRole('admin', 'manager'), asyncHandler(getBusinessAddresses));
router.post('/addresses', requireRole('admin'), asyncHandler(createBusinessAddress));
router.get('/addresses/:id', requireRole('admin', 'manager'), asyncHandler(getBusinessAddress));
router.put('/addresses/:id', requireRole('admin'), asyncHandler(updateBusinessAddress));
router.patch('/addresses/:id/default', requireRole('admin'), asyncHandler(setDefaultBusinessAddress));
router.delete('/addresses/:id', requireRole('admin'), asyncHandler(deleteBusinessAddress));

router.get('/users', requireRole('admin'), asyncHandler(listUsers));
router.post('/users', requireRole('admin'), asyncHandler(createUser));
router.put('/users/:id', requireRole('admin'), asyncHandler(updateUser));

router.get('/profile', asyncHandler(getProfile));
router.put('/profile', asyncHandler(updateProfile));

router.get('/profile/emergency-contacts', asyncHandler(getEmergencyContacts));
router.post('/profile/emergency-contacts', asyncHandler(createEmergencyContact));
router.put('/profile/emergency-contacts/:id', asyncHandler(updateEmergencyContact));
router.delete('/profile/emergency-contacts/:id', asyncHandler(deleteEmergencyContact));

router.get('/profile/documents', asyncHandler(getProfileDocuments));
router.post('/profile/documents', asyncHandler(createProfileDocument));
router.delete('/profile/documents/:id', asyncHandler(deleteProfileDocument));

export default router;
