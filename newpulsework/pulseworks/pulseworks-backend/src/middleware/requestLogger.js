const logger = require('../config/logger');

module.exports = (req, res, next) => {
  const startedAt = Date.now();

  res.on('finish', () => {
    const status = res.statusCode;
    const details = {
      method: req.method,
      path: req.path,
      status,
      durationMs: Date.now() - startedAt,
    };
    const message = `${req.method} ${req.path} ${status} ${details.durationMs}ms`;

    if (status >= 500) {
      logger.error(message, details);
    } else if (status >= 400) {
      logger.warn(message, details);
    } else {
      logger.http(message, details);
    }
  });

  next();
};
