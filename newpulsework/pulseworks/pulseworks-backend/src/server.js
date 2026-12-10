
require('dotenv').config();

const http = require('http');
const mongoose = require('mongoose');
const app = require('./app');
const connectDB = require('./config/db');
const { getSecret } = require('./config/jwtConfig');
const { initSocket } = require('./socket');
const logger = require('./config/logger');

if (!process.env.JWT_SECRET) {
  logger.error('JWT_SECRET is missing. Set it in environment variables.');
  process.exit(1);
}

getSecret();

const PORT = process.env.PORT || 5000;

const server = http.createServer(app);

initSocket(server);

const startServer = async () => {
  try {
    await connectDB();

    server.listen(PORT, '0.0.0.0', () => {
      logger.info(`PulseWorks API + Socket.IO running on port ${PORT}`);
    });

  } catch (error) {
    logger.error(`Database connection failed: ${error.message}`);
    process.exit(1);
  }
};

startServer();

const shutdown = (signal) => {
  logger.info(`${signal} received, shutting down gracefully...`);

  server.close(async () => {
    await mongoose.disconnect();
    process.exit(0);
  });
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
