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
