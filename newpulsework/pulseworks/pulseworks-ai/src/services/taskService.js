import api from './api';

const makeTaskForm = (payload, imageFile) => {
  const form = new FormData();
  Object.entries(payload).forEach(([key, value]) => {
    if (value !== undefined && value !== null) form.append(key, value);
  });
  form.append('image', imageFile);
  return form;
};

const MULTIPART_CONFIG = { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 20000 };

export const taskService = {
  list: (params) => api.get('/tasks', { params }).then((r) => r.data.data),
  get: (id) => api.get(`/tasks/${id}`).then((r) => r.data.data),
  create: async (payload, imageFile) => (await api.post(
    '/tasks',
    imageFile ? makeTaskForm(payload, imageFile) : payload,
    imageFile ? MULTIPART_CONFIG : undefined
  )).data.data,
  update: async (id, payload, imageFile) => (await api.patch(
    `/tasks/${id}`,
    imageFile ? makeTaskForm(payload, imageFile) : payload,
    imageFile ? MULTIPART_CONFIG : undefined
  )).data.data,
  removeImage: (id) => api.delete(`/tasks/${id}/image`).then((r) => r.data.data),
  addComment: (id, text) => api.post(`/tasks/${id}/comments`, { text }).then((r) => r.data.data),
  remove: (id) => api.delete(`/tasks/${id}`).then((r) => r.data),
};
