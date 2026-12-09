import api from './api';

export const teamService = {
  mine: () => api.get('/teams').then((r) => r.data.data),
  get: (teamId) => api.get(`/teams/${teamId}`).then((r) => r.data.data),
  create: (payload) => api.post('/teams', payload).then((r) => r.data.data),
  update: (teamId, payload) => api.patch(`/teams/${teamId}`, payload).then((r) => r.data.data),
  searchByAdminEmail: (adminEmail) =>
    api.get('/teams/search', { params: { adminEmail } }).then((r) => r.data.data),
  requestToJoin: (teamId) =>
    api.post(`/teams/${teamId}/join-requests`).then((r) => r.data),
  addMember: (teamId, payload) =>
    api.post(`/teams/${teamId}/members`, payload).then((r) => r.data),
  joinRequests: (teamId) =>
    api.get(`/teams/${teamId}/join-requests`).then((r) => r.data.data),
  reviewJoinRequest: (teamId, userId, status) =>
    api.patch(`/teams/${teamId}/join-requests/${userId}`, { status }).then((r) => r.data),
  removeMember: (teamId, userId) =>
    api.delete(`/teams/${teamId}/members/${userId}`).then((r) => r.data),
};
