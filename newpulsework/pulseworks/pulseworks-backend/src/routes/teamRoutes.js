const router = require('express').Router();
const c = require('../controllers/teamController');
const validateObjectId = require('../middleware/validateObjectId');
const { protect, authorize } = require('../middleware/auth');
const rateLimit = require('express-rate-limit');

router.use(protect);
const joinRequestLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  keyGenerator: (req) => req.user._id.toString(),
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many team requests. Try again later.' },
});
router.get('/search', c.searchByAdminEmail);
router.route('/')
  .get(c.getTeams)
  .post(authorize('admin'), c.createTeam);
router.post('/:id/join-requests', validateObjectId, joinRequestLimiter, c.requestToJoin);
router.get('/:id/join-requests', validateObjectId, authorize('admin', 'manager'), c.getJoinRequests);
router.patch('/:id/join-requests/:userId', validateObjectId, authorize('admin', 'manager'), c.reviewJoinRequest);
router.route('/:id')
  .all(validateObjectId)
  .get(c.getTeam)
  .put(authorize('admin', 'manager'), c.updateTeam)
  .patch(authorize('admin', 'manager'), c.updateTeam)
  .delete(authorize('admin'), c.deleteTeam);
router.post('/:id/members', validateObjectId, authorize('admin', 'manager'), c.addMember);
router.delete('/:id/members/:userId', validateObjectId, authorize('admin', 'manager'), c.removeMember);

module.exports = router;
