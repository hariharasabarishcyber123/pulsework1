import api, { withFallback } from './api';
import { mockUsers, mockProfile } from './mockStore';

const readAsDataUrl = (file) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(r.result);
  r.onerror = reject;
  r.readAsDataURL(file);
});

export const authService = {
  login: (creds) => api.post('/auth/login', creds).then((r) => r.data),
  register: (data) => api.post('/auth/register', data).then((r) => r.data),
  logout: () => api.post('/auth/logout').then((r) => r.data),
  // GET /auth/me (JWT protected)
  me: async () => (await api.get('/auth/me')).data.user,
  // Task 11 - profile image (multipart upload -> Cloudinary)
  uploadProfileImage: (file, userId) => withFallback(
    async () => {
      const form = new FormData();
      form.append('image', file);
      return (await api.post('/auth/profile-image', form, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 20000 })).data.data;
    },
    async () => mockProfile.setImage(userId, await readAsDataUrl(file))
  ),
  deleteProfileImage: (userId) => withFallback(
    async () => (await api.delete('/auth/profile-image')).data.data,
    async () => mockProfile.removeImage(userId)
  ),
};
