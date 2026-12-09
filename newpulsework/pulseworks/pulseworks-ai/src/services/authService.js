import api from './api';

export const authService = {
  login: (creds) => api.post('/auth/login', creds).then((r) => r.data),
  register: (data) => api.post('/auth/register', data).then((r) => r.data),
  logout: () => api.post('/auth/logout').then((r) => r.data),
  // GET /auth/me (JWT protected)
  me: async () => (await api.get('/auth/me')).data.user,
  // Task 11 - profile image (multipart upload -> Cloudinary)
  uploadProfileImage: async (file) => {
    const form = new FormData();
    form.append('image', file);
    return (await api.post('/auth/profile-image', form, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 20000 })).data.data;
  },
  deleteProfileImage: async () => (await api.delete('/auth/profile-image')).data.data,
};
