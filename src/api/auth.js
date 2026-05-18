import api from './client.js';
import { setAccessToken, setRefreshHandler } from './client.js';

export const loginApi = async (username, password) => {
  const response = await api.post('/auth/login', { username, password });
  if (response.data?.accessToken) {
    setAccessToken(response.data.accessToken);
  }
  return response.data;
};

export const setupApi = async (payload) => {
  const response = await api.post('/auth/setup', payload);
  if (response.data?.accessToken) {
    setAccessToken(response.data.accessToken);
  }
  return response.data;
};

export const refreshAuth = async () => {
  const response = await api.post('/auth/refresh');
  if (response.data?.accessToken) {
    setAccessToken(response.data.accessToken);
  }
  return response.data;
};

export const checkSetupStatus = async () => {
  const response = await api.get('/auth/setup');
  return response.data;
};

export const logoutApi = async () => {
  const response = await api.post('/auth/logout');
  setAccessToken(null);
  return response.data;
};

export const getProfile = async () => {
  const response = await api.get('/auth/me');
  return response.data;
};

export const changePasswordApi = async ({ currentPassword, newPassword }) => {
  const response = await api.put('/auth/change-password', { currentPassword, newPassword });
  return response.data;
};

export const updateProfileApi = async (payload) => {
  const response = await api.put('/auth/profile', payload);
  return response.data;
};

setRefreshHandler(refreshAuth);
