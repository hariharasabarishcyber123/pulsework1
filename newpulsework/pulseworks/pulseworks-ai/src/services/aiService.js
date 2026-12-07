import api from './api';

export const aiService = {
  taskDescription: (payload) => api.post('/ai/task-description', payload, { timeout: 40000 }).then((r) => r.data.data),
  projectPlan: (form) => api.post('/ai/project-plan', form, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 40000 }).then((r) => r.data.data),
};
