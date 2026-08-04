import { Router } from 'express';
import { asyncHandler } from '../../shared/utils/asyncHandler';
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

const router = Router();

router.get('/company', asyncHandler(getCompanySettings));
router.put('/company', asyncHandler(updateCompanySettings));

router.get('/addresses', asyncHandler(getBusinessAddresses));
router.post('/addresses', asyncHandler(createBusinessAddress));
router.get('/addresses/:id', asyncHandler(getBusinessAddress));
router.put('/addresses/:id', asyncHandler(updateBusinessAddress));
router.patch('/addresses/:id/default', asyncHandler(setDefaultBusinessAddress));
router.delete('/addresses/:id', asyncHandler(deleteBusinessAddress));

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
