import api from './api';

export const fileService = {
  list: () => api.get('/files').then((response) => response.data.data),
  uploadDocument: (file) => {
    const form = new FormData();
    form.append('file', file);
    return api.post('/files/upload', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 60000,
    }).then((response) => response.data.data);
  },
  ask: (question, documentId) =>
    api.post('/document-qa/ask', { question, documentId }).then((response) => response.data.data),
  removeDocument: (id) => api.delete(`/files/${id}`).then((response) => response.data),
  uploadToTeam: (teamId, file) => {
    const form = new FormData();
    form.append('teamId', teamId);
    form.append('file', file);
    return api.post('/uploads', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 20000,
    }).then((response) => response.data.data);
  },
};
