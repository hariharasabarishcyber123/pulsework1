const router = require('express').Router();
const multer = require('multer');
const { z } = require('zod');
const { protect } = require('../middleware/auth');
const asyncHandler = require('../middleware/asyncHandler');
const httpError = require('../utils/httpError');
const { generateText } = require('../services/geminiService');
const { extractPdfText } = require('../services/pdfText');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    const supported = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'];
    callback(supported.includes(file.mimetype) ? null : httpError(400, 'Upload a PDF, PNG, JPG or WEBP file'));
  },
});
const receiveSourceFile = (req, res, next) => upload.single('pdf')(req, res, (error) => {
  if (error instanceof multer.MulterError) {
    return next(httpError(400, error.code === 'LIMIT_FILE_SIZE' ? 'File exceeds 5 MB' : error.message));
  }
  next(error);
});
const planSchema = z.object({
  projectTitle: z.string().min(1),
  tasks: z.array(z.object({
    title: z.string().trim().min(3).max(120),
    description: z.string().trim().min(10).max(1000),
    priority: z.enum(['Low', 'Medium', 'High']),
    dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    subtasks: z.array(z.string()).max(5).optional().default([]),
  })).min(1).max(15),
});

router.use(protect);
router.post('/task-description', asyncHandler(async (req, res) => {
  const { title, notes = '' } = req.body;
  if (!title || typeof title !== 'string') throw httpError(400, 'Task title is required');
  const text = await generateText({
    prompt: `Write a concise 2-4 sentence task description. Return plain text only. Do not invent people, deadlines, or requirements. Title: ${title.slice(0, 120)}. Notes: ${String(notes).slice(0, 3000)}.`,
    temperature: 0.3,
    maxOutputTokens: 512,
  });
  res.json({ success: true, data: { description: text.trim().slice(0, 1000) } });
}));
router.post('/project-plan', receiveSourceFile, asyncHandler(async (req, res) => {
  if (req.file && req.file.size > 5 * 1024 * 1024) throw httpError(400, 'File exceeds 5 MB');
  let syllabus = '';
  let sourceImage;
  if (req.file) {
    if (req.file.mimetype === 'application/pdf') {
      if (req.file.buffer.subarray(0, 4).toString('ascii') !== '%PDF') throw httpError(400, 'Invalid PDF signature');
      try {
        syllabus = await extractPdfText(req.file.buffer);
        if (!syllabus.trim()) throw httpError(400, 'PDF contains no extractable text. Upload a text-based syllabus PDF.');
      } catch (error) {
        if (error.status) throw error;
        throw httpError(400, 'Could not read this PDF. Upload a valid text-based syllabus PDF.');
      }
    } else {
      const buffer = req.file.buffer;
      const validImage = (
        req.file.mimetype === 'image/png' && buffer.length >= 12 &&
        buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47
      ) || (
        req.file.mimetype === 'image/jpeg' && buffer.length >= 3 &&
        buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff
      ) || (
        req.file.mimetype === 'image/webp' && buffer.length >= 12 &&
        buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buffer.subarray(8, 12).toString('ascii') === 'WEBP'
      );
      if (!validImage) throw httpError(400, 'Invalid image signature');
      sourceImage = { buffer, mimeType: req.file.mimetype };
    }
  }
  const { projectTitle, description = '', targetDate } = req.body;
  if (!projectTitle) throw httpError(400, 'Project title is required');
  if (targetDate && !/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) throw httpError(400, 'Target date must use YYYY-MM-DD');
  const prompt = `You are creating an untrusted project planning draft. Return only valid JSON with exactly these fields: projectTitle (string), tasks (array of 1-15 objects). Each task must contain title (string), description (string), priority (Low, Medium, or High), dueDate (YYYY-MM-DD), and subtasks (array of at most 5 strings). The project title must be "${String(projectTitle).slice(0, 120).replace(/["\\]/g, '')}". The optional description is: "${String(description).slice(0, 3000).replace(/["\\]/g, '')}". Target date: ${targetDate || 'not provided'}. Syllabus text: "${syllabus.slice(0, 12000).replace(/["\\]/g, '')}". Do not include Markdown, comments, or additional fields.`;
  const text = await generateText({ prompt, json: true, temperature: 0.2, image: sourceImage });
  let parsed;
  try {
    parsed = JSON.parse(text.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim());
  } catch (_err) { throw httpError(502, 'Gemini returned malformed JSON'); }
  const result = planSchema.parse(parsed);
  for (const task of result.tasks) {
    const date = new Date(`${task.dueDate}T00:00:00Z`);
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== task.dueDate) {
      throw httpError(502, 'Gemini returned an invalid task due date');
    }
  }
  if (targetDate && result.tasks.some((task) => task.dueDate > targetDate)) throw httpError(400, 'Plan contains a task due after the target date');
  res.json({ success: true, data: result });
}));
module.exports = router;
