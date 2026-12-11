const router = require('express').Router();
const multer = require('multer');
const mongoose = require('mongoose');
const File = require('../models/File');
const Team = require('../models/Team');
const { protect } = require('../middleware/auth');
const asyncHandler = require('../middleware/asyncHandler');
const httpError = require('../utils/httpError');
const { uploadImage, isCloudinaryConfigured } = require('../utils/cloudinaryUpload');
const attachmentDisposition = require('../utils/attachmentDisposition');
const { emitTeamActivitySafe } = require('../utils/safeActivity');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    const supported = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'].includes(file.mimetype);
    cb(supported ? null : httpError(400, 'Upload a PDF, PNG, JPG or WEBP file'), supported);
  },
});

router.use(protect);
router.get('/', asyncHandler(async (req, res) => {
  const files = await File.find({ owner: req.user._id }).sort('-createdAt');
  res.json({ success: true, data: files });
}));
router.post('/', (req, res, next) => upload.single('file')(req, res, (err) => {
  if (err) return next(httpError(400, err.code === 'LIMIT_FILE_SIZE' ? 'File exceeds 5 MB' : err.message));
  if (!req.file) return next(httpError(400, 'A file is required'));
  const buffer = req.file.buffer;
  const validPdf = req.file.mimetype === 'application/pdf' && buffer.subarray(0, 4).toString('ascii') === '%PDF';
  const validPng = req.file.mimetype === 'image/png' && buffer[0] === 0x89 && buffer[1] === 0x50;
  const validJpeg = req.file.mimetype === 'image/jpeg' && buffer[0] === 0xff && buffer[1] === 0xd8;
  const validWebp = req.file.mimetype === 'image/webp' && buffer.subarray(0, 4).toString('ascii') === 'RIFF';
  if (!validPdf && !validPng && !validJpeg && !validWebp) return next(httpError(400, 'Invalid file signature'));
  next();
}), asyncHandler(async (req, res) => {
  let team = null;
  if (req.body.teamId) {
    if (!mongoose.isValidObjectId(req.body.teamId)) throw httpError(400, 'Invalid team ID');
    team = await Team.findById(req.body.teamId).select('_id manager members');
    if (!team) throw httpError(404, 'Team not found');
    const isMember = team.manager.toString() === req.user._id.toString() ||
      team.members.some((member) => member.toString() === req.user._id.toString());
    if (!isMember && req.user.role !== 'admin') {
      throw httpError(403, 'You must be a team member to upload a team file');
    }
  }

  const cloudinaryConfigured = isCloudinaryConfigured();
  let stored;
  if (cloudinaryConfigured) {
    stored = await uploadImage(req.file.buffer, {
      folder: 'pulseworks/uploads',
      resource_type: 'auto',
      transformation: [],
    });
  }
  const file = await File.create({
    owner: req.user._id,
    tenantId: req.user.tenantId || req.user._id.toString(),
    team: team?._id || null,
    originalName: req.file.originalname,
    mimeType: req.file.mimetype,
    size: req.file.size,
    storage: cloudinaryConfigured ? 'cloudinary' : 'local',
    publicId: stored?.publicId,
    url: stored?.url || '',
    data: cloudinaryConfigured ? undefined : req.file.buffer,
  });
  if (team) {
    const fileName = req.file.originalname.replace(/[\r\n\0]/g, '').slice(0, 120);
    await emitTeamActivitySafe(team._id, {
      type: 'team:file_uploaded',
      entityType: 'team',
      entityId: team._id,
      notificationType: 'team',
      title: 'Team file uploaded',
      message: `${req.user.fullName} uploaded a file to the team: ${fileName}.`,
      performedBy: req.user._id,
      metadata: { fileId: file._id.toString() },
    });
  }
  res.status(201).json({ success: true, data: file });
}));
router.get('/:id/download', asyncHandler(async (req, res) => {
  const file = await File.findOne({ _id: req.params.id, owner: req.user._id }).select('+data');
  if (!file) throw httpError(404, 'File not found');
  if (file.url) return res.redirect(file.url);
  res.setHeader('Content-Type', file.mimeType);
  res.setHeader('Content-Disposition', attachmentDisposition(file.originalName));
  res.send(file.data);
}));
router.delete('/:id', asyncHandler(async (req, res) => {
  const file = await File.findOne({ _id: req.params.id, owner: req.user._id });
  if (!file) throw httpError(404, 'File not found');
  await file.deleteOne();
  res.json({ success: true, message: 'File deleted' });
}));
module.exports = router;
