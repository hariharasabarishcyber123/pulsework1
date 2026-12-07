// CORS: only the authorized frontend origin may call the API from a browser
const allowedOrigins = () => (
  process.env.CORS_ORIGINS ||
  process.env.FRONTEND_ORIGIN ||
  'http://localhost:5173'
).split(',').map((origin) => origin.trim()).filter(Boolean);

module.exports = {
  origin(origin, callback) {
    // No Origin header = Postman / curl / server-to-server (not a browser cross-origin request)
    if (!origin || allowedOrigins().includes(origin)) return callback(null, true);
    const err = new Error(`CORS blocked: origin ${origin} is not allowed`);
    err.status = 403;
    return callback(err);
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true,
  maxAge: 600,
};
