// localStorage-backed mock database used automatically when the backend is unreachable (demo mode)
const read = (key, seed) => {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw);
  } catch { /* ignore */ }
  localStorage.setItem(key, JSON.stringify(seed));
  return seed;
};
const write = (key, val) => localStorage.setItem(key, JSON.stringify(val));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const day = (n) => new Date(Date.now() + n * 864e5).toISOString();

const SEED_USERS = [
  { _id: 'u1', fullName: 'Demo Admin', email: 'demo@pulseworks.ai', password: 'Demo@1234', role: 'admin' },
  { _id: 'u2', fullName: 'Aarav Sharma', email: 'aarav@pulseworks.ai', password: 'Employee@123', role: 'employee' },
  { _id: 'u3', fullName: 'Meera Iyer', email: 'meera@pulseworks.ai', password: 'Employee@123', role: 'manager' },
  { _id: 'u4', fullName: 'Karthik Raja', email: 'karthik@pulseworks.ai', password: 'Employee@123', role: 'employee' },
];
const SEED_TASKS = [
  { _id: 't1', title: 'Design landing page', description: 'Build hero and features sections for PulseWorks-AI.', assignedTo: 'u3', priority: 'High', dueDate: day(3), status: 'In Progress', createdAt: day(-2) },
  { _id: 't2', title: 'Set up CI pipeline', description: 'GitHub Actions for lint and build checks.', assignedTo: 'u2', priority: 'Medium', dueDate: day(7), status: 'Pending', createdAt: day(-1) },
  { _id: 't3', title: 'Write API documentation', description: 'Document all REST endpoints in Postman.', assignedTo: 'u4', priority: 'Low', dueDate: day(-1), status: 'Completed', createdAt: day(-5) },
  { _id: 't4', title: 'Integrate Axios services', description: 'Connect the frontend with the Express backend.', assignedTo: 'u2', priority: 'High', dueDate: day(5), status: 'Pending', createdAt: day(0) },
];

const safeUser = ({ password, ...u }) => u;
const users = () => read('pw_users', SEED_USERS);
const tasks = () => read('pw_tasks', SEED_TASKS);
const populate = (t) => ({ ...t, assignedTo: safeUser(users().find((u) => u._id === t.assignedTo) || { _id: t.assignedTo, fullName: 'Unknown', email: '' }) });
const fail = (status, message) => Object.assign(new Error(message), { response: { status, data: { message } } });

export const mockUsers = {
  list: () => users().map(safeUser),
  login: ({ email, password }) => {
    const u = users().find((x) => x.email === email.toLowerCase() && x.password === password);
    if (!u) throw fail(401, 'Invalid email or password');
    return { token: 'demo-token', user: safeUser(u) };
  },
  register: ({ fullName, email, password }) => {
    if (users().some((u) => u.email === email.toLowerCase())) throw fail(409, 'Duplicate value: email already exists');
    const u = { _id: uid(), fullName, email: email.toLowerCase(), password, role: 'employee' };
    write('pw_users', [...users(), u]);
    return { token: 'demo-token', user: safeUser(u) };
  },
};

export const mockTasks = {
  list: () => tasks().map(populate).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)),
  get: (id) => {
    const t = tasks().find((x) => x._id === id);
    if (!t) throw fail(404, 'Task not found');
    return populate(t);
  },
  create: (data) => {
    const t = { ...data, _id: uid(), createdAt: new Date().toISOString() };
    write('pw_tasks', [...tasks(), t]);
    return populate(t);
  },
  update: (id, data) => {
    if (!tasks().some((x) => x._id === id)) throw fail(404, 'Task not found');
    const { removeImage, ...restData } = data || {};
    const all = tasks().map((x) => {
      if (x._id !== id) return x;
      const next = { ...x, ...restData };
      if (removeImage) delete next.image;
      return next;
    });
    write('pw_tasks', all);
    return populate(all.find((x) => x._id === id));
  },
  removeImage: (id) => {
    if (!tasks().some((x) => x._id === id)) throw fail(404, 'Task not found');
    const all = tasks().map((x) => { if (x._id !== id) return x; const { image, ...rest } = x; return rest; });
    write('pw_tasks', all);
    return populate(all.find((x) => x._id === id));
  },
  remove: (id) => write('pw_tasks', tasks().filter((x) => x._id !== id)),
};

// Demo-mode profile image (stored locally as a data URL)
export const mockProfile = {
  setImage: (userId, dataUrl) => {
    const all = users().map((u) => (u._id === userId ? { ...u, profileImage: { url: dataUrl, publicId: 'demo' } } : u));
    write('pw_users', all);
    return safeUser(all.find((u) => u._id === userId) || {});
  },
  removeImage: (userId) => {
    const all = users().map((u) => { if (u._id !== userId) return u; const { profileImage, ...rest } = u; return rest; });
    write('pw_users', all);
    return safeUser(all.find((u) => u._id === userId) || {});
  },
};
