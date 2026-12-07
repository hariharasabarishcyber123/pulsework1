const User = require('../models/User');
const asyncHandler = require('../middleware/asyncHandler');
const httpError = require('../utils/httpError');
const pick = require('../utils/pick');
const { safeDeleteImage } = require('../utils/cloudinaryUpload');

const FIELDS = ['fullName', 'email', 'password'];

exports.getUsers = asyncHandler(async (_req, res) => {
  const users = await User.find().sort('fullName');
  res.json({ success: true, count: users.length, data: users });
});

exports.getUser = asyncHandler(async (req, res) => {
  if (req.user.role !== 'admin' && req.params.id !== req.user._id.toString()) {
    throw httpError(403, 'You can only view your own account');
  }
  const user = await User.findById(req.params.id);
  if (!user) throw httpError(404, 'User not found');
  res.json({ success: true, data: user });
});

exports.createUser = asyncHandler(async (req, res) => {
  const user = await User.create(pick(req.body, FIELDS));
  res.status(201).json({ success: true, data: user }); // password removed by toJSON
});

exports.updateUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id).select('+password');
  if (!user) throw httpError(404, 'User not found');
  user.set(pick(req.body, FIELDS)); // password re-hashed by pre-save hook if changed
  await user.save();
  res.json({ success: true, data: user });
});

exports.deleteUser = asyncHandler(async (req, res) => {
  if (req.params.id === req.user._id.toString()) throw httpError(403, 'You cannot delete your own account');
  const user = await User.findByIdAndDelete(req.params.id);
  if (!user) throw httpError(404, 'User not found');
  await safeDeleteImage(user.profileImage?.publicId, 'User profile image cleanup');
  res.json({ success: true, message: 'User deleted' });
});

exports.updateRole = asyncHandler(async (req, res) => {
  if (req.params.id === req.user._id.toString()) throw httpError(403, 'You cannot change your own role');
  const user = await User.findById(req.params.id);
  if (!user) throw httpError(404, 'User not found');
  if (!['user', 'admin'].includes(req.body.role)) throw httpError(400, 'Role must be user or admin');
  user.role = req.body.role;
  await user.save();
  res.json({ success: true, data: user });
});

exports.updateStatus = asyncHandler(async (req, res) => {
  if (req.params.id === req.user._id.toString()) throw httpError(403, 'You cannot disable your own account');
  const user = await User.findById(req.params.id);
  if (!user) throw httpError(404, 'User not found');
  if (typeof req.body.active !== 'boolean') throw httpError(400, 'active must be a boolean');
  user.active = req.body.active;
  await user.save();
  res.json({ success: true, data: user });
});
