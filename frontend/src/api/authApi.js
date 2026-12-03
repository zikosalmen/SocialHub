import api from './axios';

export const fetchCsrf = async () => {
  try {
    const res = await api.get('/auth/csrf');
    if (res.data?.token) {
      sessionStorage.setItem('csrfToken', res.data.token);
    }
    return res.data;
  } catch (err) {
    console.warn('Could not fetch CSRF token:', err.message);
    return null;
  }
};

export const login = async ({ email, password }) => {
  await fetchCsrf();
  const res = await api.post('/auth/login', { email, password });
  if (res.data) {
    localStorage.setItem('userSession', JSON.stringify(res.data));
  }
  return res.data;
};

export const logout = async () => {
  try {
    await api.post('/auth/logout');
  } catch (e) {
    // Ignore error on logout
  }
  localStorage.removeItem('userSession');
  sessionStorage.clear();
};

export const register = async ({ email, password, name }) => {
  await fetchCsrf();
  return api.post('/auth/register', { email, password, name });
};

export const demoLogin = async () => {
  const res = await api.post('/auth/demo');
  if (res.data) {
    const session = { ...res.data };
    localStorage.setItem('userSession', JSON.stringify(session));
    // Stocker aussi le token dans sessionStorage pour le header Authorization
    if (res.data.accessToken) {
      sessionStorage.setItem('accessToken', res.data.accessToken);
    }
  }
  return res.data;
};

