import React, { createContext, useContext, useState, useEffect } from 'react';

const ADMIN_STORAGE_KEY = 'ghuraab_admin';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [isAdmin, setIsAdmin] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(ADMIN_STORAGE_KEY);
      setIsAdmin(stored === '1');
    } catch (_) {
      setIsAdmin(false);
    }
    setReady(true);
  }, []);

  const login = (username, password) => {
    // استبدل بالتحقق من API لاحقاً
    if (username === 'admin' && password === 'admin') {
      localStorage.setItem(ADMIN_STORAGE_KEY, '1');
      setIsAdmin(true);
      return true;
    }
    return false;
  };

  const logout = () => {
    localStorage.removeItem(ADMIN_STORAGE_KEY);
    setIsAdmin(false);
  };

  return (
    <AuthContext.Provider value={{ isAdmin, ready, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
