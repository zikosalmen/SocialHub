import { createContext, useContext, useState, useEffect } from 'react';
import { login as loginApi, logout as logoutApi, fetchCsrf } from '../api/authApi';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchCsrf();
    const token = sessionStorage.getItem('accessToken');
    if (token) {
      setUser({ token });
    }
    setLoading(false);
  }, []);

  const login = async (creds) => {
    const data = await loginApi(creds);
    setUser({ token: data.accessToken });
    return data;
  };

  const logout = async () => {
    await logoutApi();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout }}>
      {!loading && children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);

