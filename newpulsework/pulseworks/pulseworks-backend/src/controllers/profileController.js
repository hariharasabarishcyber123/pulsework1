// Task 11 - profile image upload / delete (Cloudinary + MongoDB)
const User = require('../models/User');
const asyncHandler = require('../middleware/asyncHandler');
const httpError = require('../utils/httpError');
const { uploadImage, removeImageOrThrow, safeDeleteImage } = require('../utils/cloudinaryUpload');

const PROFILE_UPLOAD_OPTIONS = {
  folder: 'pulseworks/profiles',
  transformation: [{ width: 400, height: 400, crop: 'fill', gravity: 'auto' }],
};

exports.uploadProfileImage = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);
  if (!user) throw httpError(404, 'User not found');
  const oldPublicId = user.profileImage?.publicId;

  const uploaded = await uploadImage(req.file.buffer, PROFILE_UPLOAD_OPTIONS);

  try {
    user.profileImage = uploaded;
    await user.save();
  } catch (err) {
    await safeDeleteImage(uploaded.publicId, 'Orphaned profile image cleanup');
    throw err;
  }

  // replace flow: remove the previous image from Cloudinary
  await safeDeleteImage(oldPublicId, 'Old profile image cleanup');

  res.status(200).json({ success: true, message: 'Profile image uploaded', data: user });
});

exports.deleteProfileImage = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);
  if (!user) throw httpError(404, 'User not found');
  const publicId = user.profileImage?.publicId;
  if (!publicId) throw httpError(404, 'No profile image to delete');

  await removeImageOrThrow(publicId);
  user.profileImage = undefined;
  await user.save();
  res.json({ success: true, message: 'Profile image deleted', data: user });
});
