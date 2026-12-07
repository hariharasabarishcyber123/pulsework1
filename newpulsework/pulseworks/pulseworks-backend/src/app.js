const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const helmetConfig = require('./config/helmetConfig');
const corsConfig = require('./config/corsConfig');
const sanitize = require('./middleware/sanitize');
const notFound = require('./middleware/notFound');
const errorHandler = require('./middleware/errorHandler');
const rateLimit = require('express-rate-limit');

const app = express();
app.use(helmet(helmetConfig));          // security headers
app.use(cors(corsConfig));              // CORS before routes
app.use(express.json({ limit: '10kb' }));
app.use(sanitize);                      // NoSQL-injection + XSS-char sanitizer
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false }));
app.use('/api/ai', rateLimit({ windowMs: 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false }));

const routes = require('./routes');
app.use('/api', routes);                // /api/tasks, /api/users ...
app.use('/', routes);                   // /tasks, /users ... (as in the task spec)

app.use(notFound);
app.use(errorHandler);
module.exports = app;
