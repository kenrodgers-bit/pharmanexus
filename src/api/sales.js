import api from './client.js';

export const getSales = async (params = {}) => {
  const response = await api.get('/sales', { params });
  return response.data.sales || [];
};

export const getSaleById = async (id) => {
  const response = await api.get(`/sales/${id}`);
  return response.data.sale;
};

export const createSale = async (payload) => {
  const response = await api.post('/sales', payload);
  return response.data.sale;
};
