import api from './client.js';

export const getProducts = async (search) => {
  const response = await api.get('/products', {
    params: {
      search: search?.trim() || undefined,
    },
  });
  return response.data.products || [];
};

export const getProduct = async (id) => {
  const response = await api.get(`/products/${id}`);
  return response.data.product;
};

export const createProduct = async (payload) => {
  const response = await api.post('/products', payload);
  return response.data.product;
};

export const updateProduct = async (id, payload) => {
  const response = await api.patch(`/products/${id}`, payload);
  return response.data.product;
};

export const deleteProduct = async (id) => {
  const response = await api.delete(`/products/${id}`);
  return response.data;
};
