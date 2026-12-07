const Employee = require('../models/Employee');
const User = require('../models/User');
const Task = require('../models/Task');
const asyncHandler = require('../middleware/asyncHandler');
const httpError = require('../utils/httpError');

const validateLink = async (email, linkedUser) => {
  if (!linkedUser) return null;
  const user = await User.findById(linkedUser);
  if (!user || !user.active) throw httpError(400, 'Only active user accounts can be linked');
  if (user.email !== email.toLowerCase()) throw httpError(400, 'Linked account email must match employee email');
  const existing = await Employee.findOne({ linkedUser: user._id });
  if (existing) throw httpError(409, 'Account is already linked to another employee');
  return user._id;
};

exports.getAll = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.q) filter.$or = [
    { name: { $regex: req.query.q, $options: 'i' } },
    { email: { $regex: req.query.q, $options: 'i' } },
    { designation: { $regex: req.query.q, $options: 'i' } },
  ];
  if (req.query.department) filter.department = req.query.department;
  if (req.query.status && req.query.status !== 'all') filter.status = req.query.status;
  if (req.query.assignable === 'true') filter.status = 'active';
  const employees = await Employee.find(filter).populate('linkedUser', 'fullName email role active').sort('name');
  res.json({ success: true, count: employees.length, data: employees });
});

exports.getOne = asyncHandler(async (req, res) => {
  const employee = await Employee.findById(req.params.id).populate('linkedUser', 'fullName email role active');
  if (!employee) throw httpError(404, 'Employee not found');
  res.json({ success: true, data: employee });
});

exports.create = asyncHandler(async (req, res) => {
  const { name, email, department, designation, status = 'active', linkedUser = null } = req.body;
  if (!name || !email || !department || !designation) throw httpError(400, 'Name, email, department and designation are required');
  const normalizedEmail = email.trim().toLowerCase();
  let linked = null;
  if (linkedUser) {
    linked = await validateLink(normalizedEmail, linkedUser);
  }
  const employee = await Employee.create({ name, email: normalizedEmail, department, designation, status, linkedUser: linked });
  res.status(201).json({ success: true, data: employee });
});

exports.update = asyncHandler(async (req, res) => {
  const employee = await Employee.findById(req.params.id);
  if (!employee) throw httpError(404, 'Employee not found');
  const fields = ['name', 'email', 'department', 'designation', 'status'];
  for (const field of fields) if (req.body[field] !== undefined) employee[field] = req.body[field];
  employee.email = employee.email.trim().toLowerCase();
  if (req.body.linkedUser !== undefined) {
    if (req.body.linkedUser) {
      const user = await User.findById(req.body.linkedUser);
      if (!user || !user.active) throw httpError(400, 'Only active user accounts can be linked');
      if (user.email !== employee.email) throw httpError(400, 'Linked account email must match employee email');
      const conflict = await Employee.findOne({ linkedUser: user._id, _id: { $ne: employee._id } });
      if (conflict) throw httpError(409, 'Account is already linked to another employee');
      employee.linkedUser = user._id;
    } else employee.linkedUser = null;
  }
  await employee.save();
  res.json({ success: true, data: employee });
});

exports.remove = asyncHandler(async (req, res) => {
  const employee = await Employee.findById(req.params.id);
  if (!employee) throw httpError(404, 'Employee not found');
  if (await Task.exists({ assignedTo: employee._id })) {
    employee.status = 'inactive';
    employee.linkedUser = null;
    await employee.save();
    return res.json({ success: true, data: employee, message: 'Employee deactivated because task history exists' });
  }
  await employee.deleteOne();
  res.json({ success: true, message: 'Employee deleted' });
});
