import api from './client.js';

export const getUsers = async () => {
  const response = await api.get('/users');
  return response.data.users || [];
};

export const createUser = async (payload) => {
  const response = await api.post('/users', payload);
  return response.data.user;
};

export const updateUserAccount = async (id, payload) => {
  const response = await api.patch(`/users/${id}`, payload);
  return response.data.user;
};

export const resetUserPassword = async (id, password) => {
  const response = await api.patch(`/users/${id}/password`, { password });
  return response.data;
};

export const deleteUserAccount = async (id) => {
  const response = await api.delete(`/users/${id}`);
  return response.data;
};
