import { createContext, useContext, useState, useEffect } from 'react';
import { login as loginApi, demoLogin as demoLoginApi, logout as logoutApi, fetchCsrf } from '../api/authApi';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchCsrf();
    const stored = localStorage.getItem('userSession') || sessionStorage.getItem('accessToken');
    if (stored) {
      try {
        const parsed = typeof stored === 'string' && stored.startsWith('{') ? JSON.parse(stored) : { token: stored };
        setUser(parsed);
      } catch {
        setUser({ token: stored });
      }
    }
    setLoading(false);
  }, []);

  const login = async (creds) => {
    const data = await loginApi(creds);
    const session = { token: data.accessToken || 'authenticated', ...data };
    setUser(session);
    localStorage.setItem('userSession', JSON.stringify(session));
    return data;
  };

  const demoLogin = async () => {
    const data = await demoLoginApi();
    const session = { token: 'authenticated', ...data };
    setUser(session);
    localStorage.setItem('userSession', JSON.stringify(session));
    return data;
  };

  const logout = async () => {
    await logoutApi();
    localStorage.removeItem('userSession');
    sessionStorage.clear();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, demoLogin, logout }}>
      {!loading && children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);

