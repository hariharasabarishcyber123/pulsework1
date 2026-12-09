require('dotenv').config();
const http = require('http');
const mongoose = require('mongoose');
const app = require('./app');
const connectDB = require('./config/db');
const { getSecret } = require('./config/jwtConfig');
const { initSocket } = require('./socket');
const logger = require('./config/logger');

if (!process.env.JWT_SECRET) {
  logger.error('JWT_SECRET is missing in .env - set it before starting the server.');
  process.exit(1);
}
getSecret();

const PORT = process.env.PORT || 5000;
const server = http.createServer(app);
initSocket(server);

connectDB().finally(() => {
  server.listen(PORT, () =>
    logger.info(`PulseWorks API + Socket.IO running on http://localhost:${PORT} (CORS: ${process.env.CORS_ORIGINS || process.env.FRONTEND_ORIGIN || 'http://localhost:5173'})`)
  );
});

const shutdown = (signal) => {
  logger.info(`${signal} received, shutting down gracefully...`);
  server.close(() => {
    mongoose.disconnect().finally(() => process.exit(0));
  });
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
