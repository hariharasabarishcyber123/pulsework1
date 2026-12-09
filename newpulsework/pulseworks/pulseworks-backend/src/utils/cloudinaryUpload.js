const cloudinary = require('../config/cloudinaryConfig');
const httpError = require('./httpError');
const logger = require('../config/logger');

const isNonPlaceholder = (val) => typeof val === 'string' && val.trim().length > 0 && !val.trim().startsWith('your_');

exports.isCloudinaryConfigured = () =>
  isNonPlaceholder(process.env.CLOUDINARY_CLOUD_NAME) &&
  isNonPlaceholder(process.env.CLOUDINARY_API_KEY) &&
  isNonPlaceholder(process.env.CLOUDINARY_API_SECRET);

// Upload an in-memory buffer to Cloudinary
exports.uploadBuffer = (buffer, {
  folder = 'pulseworks/profiles',
  transformation = [{ width: 400, height: 400, crop: 'fill', gravity: 'auto' }],
  resource_type = 'image',
} = {}) =>
  new Promise((resolve, reject) => {
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
      return reject(new Error('Image buffer is empty'));
    }
    const stream = cloudinary.uploader.upload_stream(
      { folder, resource_type, transformation },
      (err, result) => (err ? reject(err) : resolve(result))
    );
    stream.end(buffer);
  });

exports.uploadImage = async (buffer, options) => {
  if (!exports.isCloudinaryConfigured()) throw httpError(500, 'Cloudinary is not configured');
  try {
    const result = await exports.uploadBuffer(buffer, options);
    if (!result?.secure_url || !result?.public_id) {
      throw new Error('Cloudinary returned an invalid upload result');
    }
    return { url: result.secure_url, publicId: result.public_id };
  } catch (err) {
    if (err.status) throw err;
    const message = err.http_code === 403
      ? 'Cloudinary denied the upload because this API key lacks create permission.'
      : err.message;
    throw httpError(502, `Image upload failed: ${message}`);
  }
};

exports.deleteImage = (publicId) => {
  if (!publicId) return Promise.resolve(null);
  return cloudinary.uploader.destroy(publicId, { resource_type: 'image', invalidate: true });
};

exports.removeImageOrThrow = async (publicId) => {
  if (!exports.isCloudinaryConfigured()) throw httpError(500, 'Cloudinary is not configured');
  try {
    return await exports.deleteImage(publicId);
  } catch (err) {
    const message = err.http_code === 403
      ? 'Cloudinary denied image deletion because this API key lacks delete permission.'
      : err.message;
    throw httpError(502, `Image deletion failed: ${message}`);
  }
};

exports.safeDeleteImage = async (publicId, label = 'Image cleanup') => {
  if (!publicId) return;
  try {
    await exports.deleteImage(publicId);
  } catch (err) {
    logger.error(`${label} failed`, { error: err.message, stack: err.stack });
  }
};
