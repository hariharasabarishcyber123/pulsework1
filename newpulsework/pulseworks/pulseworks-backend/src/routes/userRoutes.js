const router = require('express').Router();
const c = require('../controllers/userController');
const validateObjectId = require('../middleware/validateObjectId');
const { protect, authorize } = require('../middleware/auth');

router.use(protect); // every user route needs a valid JWT
router.route('/')
  .get(authorize('admin', 'manager'), c.getUsers)
  .post(authorize('admin'), c.createUser);
router.route('/:id')
  .all(validateObjectId)
  .get(c.getUser)
  .put(authorize('admin'), c.updateUser)
  .patch(authorize('admin'), c.updateUser)
  .delete(authorize('admin'), c.deleteUser);

module.exports = router;
