require('dotenv').config();
const app = require('./app');
const connectDB = require('./config/db');
const { getSecret } = require('./config/jwtConfig');

if (!process.env.JWT_SECRET) {
  console.error('❌ JWT_SECRET is missing in .env - set it before starting the server.');
  process.exit(1);
}
getSecret();

const PORT = process.env.PORT || 5000;
connectDB().finally(() =>
  app.listen(PORT, () => console.log(`🚀 PulseWorks API running on http://localhost:${PORT}  (CORS: ${process.env.FRONTEND_ORIGIN})`))
);
