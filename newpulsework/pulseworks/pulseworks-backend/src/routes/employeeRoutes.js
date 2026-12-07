const router = require('express').Router();
const c = require('../controllers/employeeController');
const validateObjectId = require('../middleware/validateObjectId');
const { protect, authorize } = require('../middleware/auth');

router.use(protect);
router.route('/').get(c.getAll).post(authorize('admin'), c.create);
router.route('/:id').all(validateObjectId).get(c.getOne).patch(authorize('admin'), c.update).put(authorize('admin'), c.update).delete(authorize('admin'), c.remove);
module.exports = router;
