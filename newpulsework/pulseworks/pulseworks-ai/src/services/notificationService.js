import api from './api';

export const notificationService = {
  list: () => api.get('/notifications').then((response) => response.data.data),
  markRead: (id) => api.patch(`/notifications/${id}/read`).then((response) => response.data.data),
  clear: () => api.delete('/notifications').then((response) => response.data),
};
