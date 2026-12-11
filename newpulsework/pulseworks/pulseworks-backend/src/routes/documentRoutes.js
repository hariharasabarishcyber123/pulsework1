const router = require('express').Router();
const multer = require('multer');
const mongoose = require('mongoose');
const File = require('../models/File');
const { protect } = require('../middleware/auth');
const asyncHandler = require('../middleware/asyncHandler');
const httpError = require('../utils/httpError');
const { extractPdfText } = require('../services/pdfText');
const { chunkText, upsertDocumentChunks, queryDocumentChunks, deleteDocumentVectors } = require('../services/ragService');
const { generateText } = require('../services/geminiService');
const { uploadImage, isCloudinaryConfigured } = require('../utils/cloudinaryUpload');
const { deleteImage } = require('../utils/cloudinaryUpload');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => cb(file.mimetype === 'application/pdf' ? null : httpError(400, 'Only PDF files are supported'), file.mimetype === 'application/pdf'),
});
const tenantIdFor = (user) => user.tenantId || user._id.toString();

router.use(protect);

router.get('/', asyncHandler(async (req, res) => {
  const tenantId = tenantIdFor(req.user);
  const files = await File.find({ tenantId }).sort('-createdAt');
  res.json({ success: true, data: files });
}));

router.post('/upload', (req, res, next) => upload.single('file')(req, res, (err) => {
  if (err) return next(httpError(400, err.code === 'LIMIT_FILE_SIZE' ? 'File exceeds 5 MB' : err.message));
  if (!req.file) return next(httpError(400, 'A PDF file is required'));
  if (req.file.buffer.subarray(0, 4).toString('ascii') !== '%PDF') return next(httpError(400, 'Invalid PDF file'));
  next();
}), asyncHandler(async (req, res) => {
  const tenantId = tenantIdFor(req.user);
  const text = await extractPdfText(req.file.buffer);
  const chunks = chunkText(text);
  if (!chunks.length) throw httpError(400, 'No readable text could be extracted from the PDF');

  let stored;
  if (isCloudinaryConfigured()) {
    stored = await uploadImage(req.file.buffer, { folder: 'pulseworks/documents', resource_type: 'raw' });
  }
  const file = await File.create({
    owner: req.user._id,
    tenantId,
    originalName: req.file.originalname,
    mimeType: req.file.mimetype,
    size: req.file.size,
    storage: stored ? 'cloudinary' : 'local',
    publicId: stored?.publicId,
    url: stored?.url || '',
    data: stored ? undefined : req.file.buffer,
    extractedText: text,
    chunks: chunks.map((chunk, chunkIndex) => ({ text: chunk, chunkIndex })),
  });
  await upsertDocumentChunks({ documentId: file._id, tenantId, filename: file.originalName, chunks });
  res.status(201).json({ success: true, data: file });
}));

router.post('/ask', asyncHandler(async (req, res) => {
  const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
  const documentId = typeof req.body?.documentId === 'string' ? req.body.documentId : undefined;
  if (!question) throw httpError(400, 'Question is required');
  if (documentId && !mongoose.isValidObjectId(documentId)) throw httpError(400, 'Invalid document ID');
  const tenantId = tenantIdFor(req.user);
  if (documentId) {
    const file = await File.findOne({ _id: documentId, tenantId });
    if (!file) throw httpError(404, 'Document not found');
  }
  const matches = await queryDocumentChunks({ tenantId, documentId, question });
  if (!matches.length) return res.json({ success: true, data: { answer: 'No relevant information was found in your documents.', sources: [] } });
  const context = matches.map((match, index) => `[Source ${index + 1}: ${match.filename}]\n${match.text}`).join('\n\n');
  const answer = await generateText({
    prompt: `Answer the question only from the provided document context. If the context does not contain the answer, say so clearly.\n\nContext:\n${context}\n\nQuestion:\n${question}`,
    temperature: 0.2,
    maxOutputTokens: 700,
  });
  res.json({ success: true, data: { answer, sources: matches.map(({ filename, score }) => ({ filename, score })) } });
}));

router.post('/:id/ask', asyncHandler(async (req, res) => {
  const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
  if (!question) throw httpError(400, 'Question is required');
  if (!mongoose.isValidObjectId(req.params.id)) throw httpError(400, 'Invalid document ID');
  const tenantId = tenantIdFor(req.user);
  const file = await File.findOne({ _id: req.params.id, tenantId });
  if (!file) throw httpError(404, 'Document not found');
  const matches = await queryDocumentChunks({ tenantId, documentId: file._id, question });
  if (!matches.length) return res.json({ success: true, data: { answer: 'No relevant information was found in this document.', sources: [] } });
  const context = matches.map((match, index) => `[Source ${index + 1}: ${match.filename}]\n${match.text}`).join('\n\n');
  const answer = await generateText({
    prompt: `Answer the question only from the provided document context. If the context does not contain the answer, say so clearly.\n\nContext:\n${context}\n\nQuestion:\n${question}`,
    temperature: 0.2,
    maxOutputTokens: 700,
  });
  res.json({ success: true, data: { answer, sources: matches.map(({ filename, score }) => ({ filename, score })) } });
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw httpError(400, 'Invalid document ID');
  const tenantId = tenantIdFor(req.user);
  const file = await File.findOne({ _id: req.params.id, tenantId });
  if (!file) throw httpError(404, 'Document not found');
  await deleteDocumentVectors({ documentId: file._id, tenantId });
  if (file.publicId) await deleteImage(file.publicId).catch(() => null);
  await file.deleteOne();
  res.json({ success: true, message: 'Document deleted' });
}));

module.exports = router;
