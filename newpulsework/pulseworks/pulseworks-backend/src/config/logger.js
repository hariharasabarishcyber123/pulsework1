const fs = require('fs');
const path = require('path');
const { createLogger, format, transports } = require('winston');
require('winston-daily-rotate-file');

const logsDirectory = path.resolve(__dirname, '../../logs');
fs.mkdirSync(logsDirectory, { recursive: true });

const logFormat = format.combine(
  format.errors({ stack: true }),
  format.splat(),
  format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  format.printf(({ timestamp, level, message, stack, ...metadata }) => {
    const details = Object.keys(metadata).length ? ` ${JSON.stringify(metadata)}` : '';
    return `${timestamp} [${level}]: ${stack || message}${details}`;
  })
);

const logger = createLogger({
  levels: {
    error: 0,
    warn: 1,
    info: 2,
    http: 3,
    debug: 4,
  },
  level: process.env.LOG_LEVEL || 'debug',
  transports: [
    new transports.DailyRotateFile({
      filename: path.join(logsDirectory, 'application-%DATE%.log'),
      datePattern: 'YYYY-MM-DD',
      maxSize: '20m',
      maxFiles: '14d',
      zippedArchive: true,
      level: 'debug',
      format: logFormat,
    }),
    new transports.DailyRotateFile({
      filename: path.join(logsDirectory, 'error-%DATE%.log'),
      datePattern: 'YYYY-MM-DD',
      maxSize: '20m',
      maxFiles: '14d',
      zippedArchive: true,
      level: 'error',
      format: logFormat,
    }),
  ],
});

if (process.env.NODE_ENV !== 'production') {
  logger.add(new transports.Console({
    format: format.combine(format.colorize(), logFormat),
  }));
}

module.exports = logger;
