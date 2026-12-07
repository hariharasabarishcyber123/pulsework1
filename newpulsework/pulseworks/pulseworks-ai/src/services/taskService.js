import api, { withFallback } from './api';
import { mockTasks } from './mockStore';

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
  create: (payload, imageFile) => {
    const request = async () => (await api.post(
      '/tasks',
      imageFile ? makeTaskForm(payload, imageFile) : payload,
      imageFile ? MULTIPART_CONFIG : undefined
    )).data.data;
    return request();
  },
  update: (id, payload, imageFile) => {
    const request = async () => (await api.patch(
      `/tasks/${id}`,
      imageFile ? makeTaskForm(payload, imageFile) : payload,
      imageFile ? MULTIPART_CONFIG : undefined
    )).data.data;
    return request();
  },
  removeImage: (id) => withFallback(async () => (await api.delete(`/tasks/${id}/image`)).data.data, async () => mockTasks.removeImage(id)),
  remove: (id) => api.delete(`/tasks/${id}`).then((r) => r.data),
};
