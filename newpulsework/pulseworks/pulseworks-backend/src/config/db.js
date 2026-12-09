const mongoose = require('mongoose');
const ensureEmployeeIndexes = require('./ensureEmployeeIndexes');
const logger = require('./logger');

mongoose.set('bufferCommands', false); // fail fast when DB is down

module.exports = async function connectDB() {
  const uri = process.env.MONGO_URI;
  if (!uri || uri.includes('<')) {
    logger.warn('MONGO_URI not configured - MongoDB-backed APIs are unavailable.');
    return false;
  }
  try {
    await mongoose.connect(uri, { dbName: 'pulseworksDB', serverSelectionTimeoutMS: 8000 });
    await ensureEmployeeIndexes();
    logger.info(`MongoDB connected (db: ${mongoose.connection.name})`);
    return true;
  } catch (err) {
    logger.error(`MongoDB connection or index migration failed: ${err.message}`, { stack: err.stack });
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
    return false;
  }
};
