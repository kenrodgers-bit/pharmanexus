import axios from 'axios';

let accessToken = null;
let refreshHandler = null;

export const setAccessToken = (token) => {
  accessToken = token;
};

export const setRefreshHandler = (handler) => {
  refreshHandler = handler;
};

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;
    if (
      !originalRequest ||
      originalRequest._retry ||
      status !== 401 ||
      originalRequest.url?.includes('/auth/refresh')
    ) {
      return Promise.reject(error);
    }

    originalRequest._retry = true;
    if (typeof refreshHandler === 'function') {
      try {
        const refreshResponse = await refreshHandler();
        if (refreshResponse?.accessToken) {
          setAccessToken(refreshResponse.accessToken);
          originalRequest.headers.Authorization = `Bearer ${refreshResponse.accessToken}`;
          return api(originalRequest);
        }
      } catch (refreshError) {
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);

export default api;
