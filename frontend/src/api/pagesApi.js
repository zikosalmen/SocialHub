import api from './axios';

export const getPages = async () => {
  const res = await api.get('/pages', {
    headers: { Accept: 'application/xml' },
  });
  return res.data;
};

export const disconnectPage = async (pageId) => {
  const res = await api.delete(`/pages/${pageId}`, {
    headers: { Accept: 'application/xml' },
  });
  return res.data;
};

