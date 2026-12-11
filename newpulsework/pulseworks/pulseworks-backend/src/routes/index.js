const router = require('express').Router();
const mongoose = require('mongoose');
const requireDb = require('../middleware/requireDb');
const { isCloudinaryConfigured } = require('../utils/cloudinaryUpload');

router.get('/health', (_req, res) =>
  res.json({
    status: 'ok',
    db: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    cloudinary: isCloudinaryConfigured() ? 'configured' : 'not_configured',
    uptime: Math.round(process.uptime()),
  })
);
router.get('/health/dependencies', (_req, res) =>
  res.json({
    mongodb: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    cloudinary: isCloudinaryConfigured() ? 'configured' : 'not_configured',
    gemini: process.env.GEMINI_API_KEY ? 'configured' : 'not_configured',
  })
);
router.use('/employees', requireDb, require('./employeeRoutes'));
router.use('/teams', requireDb, require('./teamRoutes'));
router.use('/tasks', requireDb, require('./taskRoutes'));       // Task 9 (MongoDB)
router.use('/projects', requireDb, require('./projectRoutes'));
router.use('/users', requireDb, require('./userRoutes'));
router.use('/auth', requireDb, require('./authRoutes'));
router.use('/admin', requireDb, require('./adminRoutes'));
router.use('/notifications', requireDb, require('./notificationRoutes'));
router.use('/uploads', requireDb, require('./uploadRoutes'));
router.use('/files', requireDb, require('./documentRoutes'));
router.use('/document-qa', requireDb, require('./documentRoutes'));
router.use('/ai', require('./aiRoutes'));
module.exports = router;
