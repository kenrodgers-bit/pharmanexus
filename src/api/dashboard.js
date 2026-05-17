import api from './client.js';

export const getDashboardOverview = async () => {
  const response = await api.get('/dashboard/overview');
  return response.data;
};

export const getCashierDashboard = async () => {
  const response = await api.get('/dashboard/cashier');
  return response.data;
};
