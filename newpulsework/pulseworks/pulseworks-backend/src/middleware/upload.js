// Task 11 - Multer (memoryStorage) with size + type validation
const path = require('path');
const multer = require('multer');
const sanitize = require('./sanitize');
const httpError = require('../utils/httpError');

const MAX_SIZE = 5 * 1024 * 1024;
const ALLOWED_EXT = ['.jpg', '.jpeg', '.png', '.webp'];
const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp'];

const fileFilter = (_req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  if (!ALLOWED_EXT.includes(ext) || !ALLOWED_MIME.includes(file.mimetype)) {
    return cb(httpError(400, 'Only JPG, JPEG, PNG and WEBP images are allowed'));
  }
  cb(null, true);
};

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_SIZE, files: 1 },
  fileFilter,
});

const hasValidSignature = (file) => {
  const buffer = file.buffer;
  if (!buffer || buffer.length < 12) return false;
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return file.mimetype === 'image/png';
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return file.mimetype === 'image/jpeg';
  if (buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP') return file.mimetype === 'image/webp';
  return false;
};

const handleImageUpload = (required) => (req, res, next) =>
  upload.single('image')(req, res, (err) => {
    if (!err && required && !req.file) return next(httpError(400, 'No image uploaded. Send a file in the "image" field'));
    if (!err && req.file && !hasValidSignature(req.file)) return next(httpError(400, 'Invalid image file signature'));
    if (!err) return sanitize(req, res, next);
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') return next(httpError(400, 'Image too large. Maximum size is 5 MB'));
      if (err.code === 'LIMIT_UNEXPECTED_FILE') return next(httpError(400, 'Unexpected field. Use the "image" field'));
      return next(httpError(400, err.message));
    }
    next(err);
  });

exports.uploadProfileImage = handleImageUpload(true);
exports.uploadTaskImage = handleImageUpload(false);
exports.MAX_SIZE = MAX_SIZE;
