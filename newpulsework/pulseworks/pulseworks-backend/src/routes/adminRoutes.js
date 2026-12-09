const router = require('express').Router();
const c = require('../controllers/userController');
const validateObjectId = require('../middleware/validateObjectId');
const { protect, authorize } = require('../middleware/auth');

router.use(protect, authorize('admin'));
router.get('/users', c.getUsers);
router.get('/users/search', c.getUsers);
router.post('/users', c.createUser);
router.put('/users/:id', validateObjectId, c.updateUser);
router.patch('/users/:id', validateObjectId, c.updateUser);
router.delete('/users/:id', validateObjectId, c.deleteUser);
router.patch('/users/:id/role', validateObjectId, c.updateRole);
router.patch('/users/:id/status', validateObjectId, c.updateStatus);
router.patch('/users/:id/approval', validateObjectId, c.reviewSignup);

module.exports = router;
