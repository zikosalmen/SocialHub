import api from './axios';

// ── Fichier (Excel .xlsx / CSV / XML) ──────────────────────────────────────
export const previewFile = async (file, mapping = {}) => {
  const form = new FormData();
  form.append('file', file);
  if (Object.keys(mapping).length > 0) {
    form.append('mapping', JSON.stringify(mapping));
  }
  const res = await api.post('/catalogues/preview/file', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return res.data;
};

export const importFile = async (file, mapping = {}) => {
  const form = new FormData();
  form.append('file', file);
  if (Object.keys(mapping).length > 0) {
    form.append('mapping', JSON.stringify(mapping));
  }
  const res = await api.post('/catalogues/import/file', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return res.data;
};

export const importXml = async (file, xsdFile = null) => {
  const form = new FormData();
  form.append('file', file);
  if (xsdFile) form.append('xsd', xsdFile);
  const res = await api.post('/catalogues/import/xml', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return res.data;
};

// Legacy alias used by old CataloguePage
export const importCatalogue = async (file) => importFile(file);

// ── Base de données SQL (PostgreSQL / MySQL) ───────────────────────────────
export const importDatabase = async (payload) => {
  const res = await api.post('/catalogues/import/database', payload);
  return res.data;
};

// ── MongoDB Atlas (Data API) ───────────────────────────────────────────────
export const importMongodb = async (payload) => {
  const res = await api.post('/catalogues/import/mongodb', payload);
  return res.data;
};

// ── Supabase (PostgREST) ───────────────────────────────────────────────────
export const getSupabaseConfig = async () => {
  const res = await api.get('/catalogues/supabase/config');
  return res.data;
};

export const analyzeSupabase = async (payload) => {
  const res = await api.post('/catalogues/supabase/analyze', payload);
  return res.data;
};

export const importSupabase = async (payload) => {
  const res = await api.post('/catalogues/import/supabase', payload);
  return res.data;
};

// ── REST externe ──────────────────────────────────────────────────────────
export const importRest = async (payload) => {
  const res = await api.post('/catalogues/import/rest', payload);
  return res.data;
};

// ── Catalogue courant ──────────────────────────────────────────────────────
export const getCatalogue = async () => {
  const res = await api.get('/catalogue', {
    headers: { Accept: 'application/xml' },
  });
  return res.data;
};

export const getCatalogueJson = async () => {
  const res = await api.get('/catalogues/current');
  return res.data;
};

export const getCatalogueHistory = async () => {
  const res = await api.get('/catalogues/history');
  return res.data;
};

export const clearCatalogue = async () => {
  const res = await api.delete('/catalogues');
  return res.data;
};

export const searchProducts = async ({ category, maxPrice, inStockOnly } = {}) => {
  const res = await api.get('/catalogue/products', {
    params: { category, maxPrice, inStockOnly },
    headers: { Accept: 'application/xml' },
  });
  return res.data;
};
