import api from './api';

export const projectService = {
  create: (data) => api.post('/projects', data).then((response) => response.data.data),
  update: (id, data) => api.patch(`/projects/${id}`, data).then((response) => response.data.data),
  remove: (id) => api.delete(`/projects/${id}`).then((response) => response.data),
};
