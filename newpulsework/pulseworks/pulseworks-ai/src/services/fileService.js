import api from './api';

export const fileService = {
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
