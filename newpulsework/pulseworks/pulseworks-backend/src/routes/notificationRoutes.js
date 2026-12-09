const router = require('express').Router();
const Notification = require('../models/Notification');
const { protect } = require('../middleware/auth');
const asyncHandler = require('../middleware/asyncHandler');
const httpError = require('../utils/httpError');

router.use(protect);
router.get('/', asyncHandler(async (req, res) => {
  const notifications = await Notification.find({ user: req.user._id }).sort('-createdAt').limit(100);
  res.json({ success: true, data: notifications });
}));
router.delete('/', asyncHandler(async (req, res) => {
  const result = await Notification.deleteMany({ user: req.user._id });
  res.json({ success: true, deletedCount: result.deletedCount });
}));
router.patch('/:id/read', asyncHandler(async (req, res) => {
  const notification = await Notification.findOne({ _id: req.params.id, user: req.user._id });
  if (!notification) throw httpError(404, 'Notification not found');
  notification.read = true;
  await notification.save();
  res.json({ success: true, data: notification });
}));
module.exports = router;
