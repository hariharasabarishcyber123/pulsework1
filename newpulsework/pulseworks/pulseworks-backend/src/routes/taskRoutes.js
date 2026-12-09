const router = require('express').Router();
const c = require('../controllers/taskController');
const validateObjectId = require('../middleware/validateObjectId');
const { protect } = require('../middleware/auth');
const { uploadTaskImage } = require('../middleware/upload');

router.use(protect); // every task route needs a valid JWT
router.route('/').get(c.getTasks).post(uploadTaskImage, c.createTask);
router.route('/:id')
  .all(validateObjectId)
  .get(c.getTask)
  .put(uploadTaskImage, c.updateTask)
  .patch(uploadTaskImage, c.updateTask)
  .delete(c.deleteTask);
router.post('/:id/comments', validateObjectId, c.addComment);
router.delete('/:id/image', validateObjectId, c.deleteTaskImage);
module.exports = router;
