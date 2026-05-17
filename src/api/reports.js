import api from './client.js';

export const getDailyReport = async (date) => {
  const response = await api.get('/reports/daily', { params: { date } });
  return response.data;
};

export const getSummaryReport = async (range) => {
  const response = await api.get('/reports/summary', { params: { range } });
  return response.data;
};

export const downloadReportExport = async ({ format, period, from, to }) => {
  const response = await api.get('/reports/export', {
    params: { format, period, from, to },
    responseType: 'blob',
  });
  return response;
};
