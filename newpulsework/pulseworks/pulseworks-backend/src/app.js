const fs = require('fs');
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const helmetConfig = require('./config/helmetConfig');
const corsConfig = require('./config/corsConfig');
const requestLogger = require('./middleware/requestLogger');
const cookieCsrfProtection = require('./middleware/cookieCsrfProtection');
const sanitize = require('./middleware/sanitize');
const notFound = require('./middleware/notFound');
const errorHandler = require('./middleware/errorHandler');
const rateLimit = require('express-rate-limit');

const app = express();
app.set('trust proxy', 1);
app.use(requestLogger);
app.use(helmet(helmetConfig));          // security headers
app.use(cors(corsConfig));              // CORS before routes
app.use(cookieParser());
app.use(express.json({ limit: '10kb' }));
app.use(cookieCsrfProtection);
app.use(sanitize);                      // NoSQL-injection + XSS-char sanitizer
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false }));
app.use('/api/ai', rateLimit({ windowMs: 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false }));

const routes = require('./routes');
app.use('/api', routes);                // /api/tasks, /api/users ...
app.use('/api', notFound);

const frontendDist = path.resolve(__dirname, '../../pulseworks-ai/dist');
const frontendIndex = path.join(frontendDist, 'index.html');
if (process.env.SERVE_FRONTEND !== 'false' && fs.existsSync(frontendIndex)) {
  app.use(express.static(frontendDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    return res.sendFile(frontendIndex);
  });
}

app.use(notFound);
app.use(errorHandler);
module.exports = app;
