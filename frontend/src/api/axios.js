import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  withCredentials: true,
});

api.interceptors.request.use(async (config) => {
  const csrfToken = sessionStorage.getItem('csrfToken');
  if (csrfToken) {
    config.headers['X-XSRF-TOKEN'] = csrfToken;
  }
  // Try sessionStorage first, then localStorage as fallback (survives tab close)
  let accessToken = sessionStorage.getItem('accessToken');
  if (!accessToken) {
    try {
      const stored = JSON.parse(localStorage.getItem('userSession') || '{}');
      accessToken = stored.accessToken || stored.token || null;
      if (accessToken && accessToken !== 'authenticated') {
        sessionStorage.setItem('accessToken', accessToken);
      }
    } catch {}
  }
  if (accessToken) {
    config.headers['Authorization'] = `Bearer ${accessToken}`;
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const url = error.config?.url || '';
    const isAiOrExternalTest = url.includes('test-prompt') ||
                               url.includes('test-ai') ||
                               url.includes('test-meta') ||
                               url.includes('/config/keys') ||
                               error.response?.data?.provider ||
                               error.response?.data?.error?.includes('Groq') ||
                               error.response?.data?.error?.includes('Gemini');

    // N'expulser vers /login que si c'est réellement la session utilisateur PagePilot qui est invalide
    if (error.response?.status === 401 && !isAiOrExternalTest && !window.location.pathname.includes('/login')) {
      sessionStorage.removeItem('accessToken');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

export default api;

