import axios from 'axios';

// Task 6 - external Mock REST API (JSONPlaceholder)
const mock = axios.create({ baseURL: 'https://jsonplaceholder.typicode.com', timeout: 8000 });

export const teamService = {
  list: async () => (await mock.get('/users')).data,
  todos: async (userId) => (await mock.get('/todos', { params: { userId } })).data,
};
