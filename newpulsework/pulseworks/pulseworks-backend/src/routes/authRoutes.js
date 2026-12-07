const router = require('express').Router();
const c = require('../controllers/authController');
const profile = require('../controllers/profileController');
const { protect } = require('../middleware/auth');
const { uploadProfileImage } = require('../middleware/upload');
const validateBody = require('../middleware/validateBody');
const { registerSchema, loginSchema } = require('../validators/authSchemas');

router.post('/register', validateBody(registerSchema), c.register);
router.post('/login', validateBody(loginSchema), c.login);
router.post('/logout', protect, c.logout);
router.get('/me', protect, c.me);

// Task 11 - authenticated profile image APIs
router.post('/profile-image', protect, uploadProfileImage, profile.uploadProfileImage);
router.delete('/profile-image', protect, profile.deleteProfileImage);
router.put('/profile-photo', protect, uploadProfileImage, profile.uploadProfileImage);

module.exports = router;
