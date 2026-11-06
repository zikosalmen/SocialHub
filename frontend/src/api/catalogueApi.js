import api from './axios';

export const importCatalogue = async (file) => {
  const formData = new FormData();
  formData.append('file', file);
  const res = await api.post('/catalogue/import', formData, {
    headers: { 'Content-Type': 'multipart/form-data', Accept: 'application/xml' },
  });
  return res.data;
};

export const getCatalogue = async () => {
  const res = await api.get('/catalogue', {
    headers: { Accept: 'application/xml' },
  });
  return res.data;
};

export const searchProducts = async ({ category, maxPrice, inStockOnly } = {}) => {
  const res = await api.get('/catalogue/products', {
    params: { category, maxPrice, inStockOnly },
    headers: { Accept: 'application/xml' },
  });
  return res.data;
};

