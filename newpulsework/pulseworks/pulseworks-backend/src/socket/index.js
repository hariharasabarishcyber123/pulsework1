const { Server } = require('socket.io');
const Team = require('../models/Team');
const corsConfig = require('../config/corsConfig');
const logger = require('../config/logger');
const { COOKIE_NAME, parseCookieHeader, verifyTokenAndLoadUser } = require('../middleware/auth');

let ioInstance = null;

const getSocketToken = (socket) => {
  return parseCookieHeader(socket.handshake.headers?.cookie || '')[COOKIE_NAME] || null;
};

exports.initSocket = (httpServer) => {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: corsConfig.origin,
      credentials: true,
      methods: ['GET', 'POST'],
    },
    allowRequest: (request, callback) => {
      corsConfig.origin(request.headers.origin, (error) => callback(error || null, !error));
    },
    maxHttpBufferSize: 1e6,
    perMessageDeflate: false,
  });

  ioInstance.use(async (socket, next) => {
    try {
      const token = getSocketToken(socket);
      const { user, decoded } = await verifyTokenAndLoadUser(token);
      socket.user = user;
      socket.authExpiresAt = decoded.exp;
      next();
    } catch (err) {
      next(new Error('Socket authentication failed'));
    }
  });

  ioInstance.on('connection', async (socket) => {
    const userId = socket.user._id.toString();
    socket.join(`user:${userId}`);
    if (socket.user.role === 'admin') {
      socket.join('role:admin');
    }

    const expiryTimer = setTimeout(
      () => socket.disconnect(true),
      Math.max(0, socket.authExpiresAt * 1000 - Date.now())
    );
    expiryTimer.unref?.();

    try {
      const teams = await Team.find({
        $or: [{ manager: socket.user._id }, { members: socket.user._id }],
      }).select('_id');
      for (const team of teams) {
        socket.join(`team:${team._id.toString()}`);
      }
    } catch (err) {
      logger.error('Failed to join team rooms', { error: err.message, stack: err.stack });
    }

    socket.on('disconnect', () => clearTimeout(expiryTimer));
  });

  return ioInstance;
};

exports.getIO = () => ioInstance;
exports.getSocketToken = getSocketToken;

exports.disconnectUserSockets = async (userId) => {
  if (!ioInstance || !userId) return;
  ioInstance.in(`user:${userId.toString()}`).disconnectSockets(true);
};

exports.addUserToTeamRoom = async (userId, teamId) => {
  if (!ioInstance || !userId || !teamId) return;
  const sockets = await ioInstance.in(`user:${userId.toString()}`).fetchSockets();
  for (const sock of sockets) {
    sock.join(`team:${teamId.toString()}`);
  }
};

exports.removeUserFromTeamRoom = async (userId, teamId) => {
  if (!ioInstance || !userId || !teamId) return;
  const sockets = await ioInstance.in(`user:${userId.toString()}`).fetchSockets();
  for (const sock of sockets) {
    sock.leave(`team:${teamId.toString()}`);
  }
};
