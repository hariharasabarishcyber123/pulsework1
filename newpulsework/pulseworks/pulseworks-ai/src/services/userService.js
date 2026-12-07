import api, { withFallback } from './api';
import { mockUsers } from './mockStore';

export const userService = {
  list: () => withFallback(async () => (await api.get('/users')).data.data, async () => mockUsers.list()),
};
