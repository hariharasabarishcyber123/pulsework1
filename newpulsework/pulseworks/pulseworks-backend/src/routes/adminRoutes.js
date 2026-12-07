const router = require('express').Router();
const c = require('../controllers/userController');
const validateObjectId = require('../middleware/validateObjectId');
const { protect, authorize } = require('../middleware/auth');

router.use(protect, authorize('admin'));
router.get('/users', c.getUsers);
router.patch('/users/:id/role', validateObjectId, c.updateRole);
router.patch('/users/:id/status', validateObjectId, c.updateStatus);

module.exports = router;
