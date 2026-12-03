import { createContext, useContext, useState, useEffect } from 'react';
import { login as loginApi, demoLogin as demoLoginApi, logout as logoutApi, fetchCsrf } from '../api/authApi';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchCsrf();
    const storedSession = localStorage.getItem('userSession');
    const storedToken = sessionStorage.getItem('accessToken');
    if (storedSession) {
      try {
        const parsed = JSON.parse(storedSession);
        setUser(parsed);
        // Restaurer le token dans sessionStorage pour le header Authorization
        const token = parsed.accessToken || parsed.token;
        if (token && token !== 'authenticated' && !storedToken) {
          sessionStorage.setItem('accessToken', token);
        }
      } catch {
        setUser(null);
        localStorage.removeItem('userSession');
      }
    } else if (storedToken) {
      setUser({ token: storedToken });
    }
    setLoading(false);
  }, []);

  const login = async (creds) => {
    const data = await loginApi(creds);
    const session = { token: data.accessToken, ...data };
    setUser(session);
    localStorage.setItem('userSession', JSON.stringify(session));
    if (data.accessToken) {
      sessionStorage.setItem('accessToken', data.accessToken);
    }
    return data;
  };

  const demoLogin = async () => {
    const data = await demoLoginApi();
    // Utiliser le vrai accessToken JWT (pas un placeholder)
    const session = { token: data.accessToken, ...data };
    setUser(session);
    localStorage.setItem('userSession', JSON.stringify(session));
    if (data.accessToken) {
      sessionStorage.setItem('accessToken', data.accessToken);
    }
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

