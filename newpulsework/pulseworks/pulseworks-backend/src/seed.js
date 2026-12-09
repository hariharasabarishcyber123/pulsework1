require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const User = require('./models/User');
const Task = require('./models/Task');
const Team = require('./models/Team');
const Employee = require('./models/Employee');
const logger = require('./config/logger');

(async () => {
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_SEED !== 'true') {
    logger.error('Refusing to seed in production');
    process.exit(1);
  }
  if (!(await connectDB())) process.exit(1);
  await Promise.all([User.deleteMany(), Task.deleteMany(), Team.deleteMany(), Employee.deleteMany()]);
  const users = await User.create([
    { fullName: 'Admin User', email: 'admin@pulseworks.ai', password: 'Admin@1234', role: 'admin' },
    { fullName: 'Aarav Sharma', email: 'aarav@pulseworks.ai', password: 'Employee@123', role: 'user' },
    { fullName: 'Meera Iyer', email: 'meera@pulseworks.ai', password: 'Employee@123', role: 'user' },
    { fullName: 'Karthik Raja', email: 'karthik@pulseworks.ai', password: 'Employee@123' },
  ]);
  const team = await Team.create({ name: 'PulseWorks Team', manager: users[0]._id, members: users.map((u) => u._id) });
  const employees = await Employee.create([
    { name: 'Aarav Sharma', email: 'aarav@pulseworks.ai', department: 'Engineering', designation: 'Frontend Developer', linkedUser: users[1]._id },
    { name: 'Meera Iyer', email: 'meera@pulseworks.ai', department: 'Design', designation: 'UI/UX Designer', linkedUser: users[2]._id },
    { name: 'Karthik Raja', email: 'karthik@pulseworks.ai', department: 'Engineering', designation: 'Backend Developer', linkedUser: users[3]._id },
  ]);
  const d = (n) => {
    const date = new Date(Date.now() + n * 864e5);
    return date.toISOString().slice(0, 10);
  };
  await Task.create([
    { title: 'Design landing page', description: 'Build hero and features sections', assignedTo: employees[1]._id, team: team._id, creator: users[0]._id, priority: 'High', dueDate: d(3), status: 'In Progress' },
    { title: 'Set up CI pipeline', description: 'GitHub Actions for lint and build', assignedTo: employees[0]._id, team: team._id, creator: users[0]._id, priority: 'Medium', dueDate: d(7), status: 'Pending' },
    { title: 'Write API docs', description: 'Document all REST endpoints in Postman', assignedTo: employees[2]._id, team: team._id, creator: users[0]._id, priority: 'Low', dueDate: d(-1), status: 'Completed' },
  ]);
  logger.info('Seed completed');
  await mongoose.disconnect();
})();
