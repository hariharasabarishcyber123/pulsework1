import api from './api';

export const employeeService = {
  list: (params = {}) => api.get('/employees', { params }).then((r) => r.data.data),
  get: (id) => api.get(`/employees/${id}`).then((r) => r.data.data),
  create: (payload) => api.post('/employees', payload).then((r) => r.data.data),
  update: (id, payload) => api.patch(`/employees/${id}`, payload).then((r) => r.data.data),
  remove: (id) => api.delete(`/employees/${id}`).then((r) => r.data),
};

export const adminUserService = {
  list: (params = {}) => api.get('/admin/users', { params }).then((r) => r.data.data),
  setRole: (id, role) => api.patch(`/admin/users/${id}/role`, { role }).then((r) => r.data.data),
  setStatus: (id, active) => api.patch(`/admin/users/${id}/status`, { active }).then((r) => r.data.data),
  reviewSignup: (id, status) => api.patch(`/admin/users/${id}/approval`, { status }).then((r) => r.data.data),
};
