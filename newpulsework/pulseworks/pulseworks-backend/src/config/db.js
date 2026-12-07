const mongoose = require('mongoose');

mongoose.set('bufferCommands', false); // fail fast when DB is down

module.exports = async function connectDB() {
  const uri = process.env.MONGO_URI;
  if (!uri || uri.includes('<')) {
    console.warn('⚠️  MONGO_URI not configured - running without MongoDB (employee API still works).');
    return false;
  }
  try {
    await mongoose.connect(uri, { dbName: 'pulseworksDB', serverSelectionTimeoutMS: 8000 });
    console.log(`✅ MongoDB connected (db: ${mongoose.connection.name})`);
    return true;
  } catch (err) {
    console.error('❌ MongoDB connection failed:', err.message);
    return false;
  }
};
