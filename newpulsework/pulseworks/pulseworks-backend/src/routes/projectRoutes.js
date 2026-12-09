const router = require('express').Router();
const controller = require('../controllers/projectController');
const { protect } = require('../middleware/auth');
const validateObjectId = require('../middleware/validateObjectId');

router.use(protect);
router.route('/')
  .get(controller.list)
  .post(controller.create);
router.route('/:id')
  .all(validateObjectId)
  .get(controller.get)
  .patch(controller.update)
  .put(controller.update)
  .delete(controller.remove);

module.exports = router;
