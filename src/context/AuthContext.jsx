import React, { createContext, useContext, useState, useEffect } from 'react';
import { loadDataFromStorage } from '../utils/appStorage';

const STORAGE_KEY = 'ghuraab_admin';

const AuthContext = createContext(null);

function getStoredUser() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    return data?.user ?? null;
  } catch (_) {
    return null;
  }
}

function setStoredUser(user) {
  try {
    if (user) localStorage.setItem(STORAGE_KEY, JSON.stringify({ user }));
    else localStorage.removeItem(STORAGE_KEY);
  } catch (_) {}
}

// حساب لكل دور — للتجربة ومعرفة الي يضبط والي لا. المدير العام له كل الصلاحيات وقسم الصلاحيات (يفوقهم كلهم).
const DEFAULT_USERS = [
  { id: '1', username: 'super_admin', password: 'super_admin', role: 'super_admin', name: 'مدير عام (كامل الصلاحيات)', departmentId: null },
  { id: '2', username: 'admin', password: 'admin', role: 'admin', name: 'مدير', departmentId: null },
  { id: '3', username: 'supervisor', password: 'supervisor', role: 'supervisor', name: 'مشرف', departmentId: null },
  { id: '4', username: 'employee', password: 'employee', role: 'employee', name: 'موظف', departmentId: 'dept1' },
];

// جلب قائمة المستخدمين من نفس مصدر التخزين (IndexedDB) ليتطابق تسجيل الدخول مع بيانات التطبيق
async function getUsersFromStorage() {
  try {
    const data = await loadDataFromStorage();
    return Array.isArray(data?.users) ? data.users : DEFAULT_USERS;
  } catch (_) {
    return DEFAULT_USERS;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setUser(getStoredUser());
    setReady(true);
  }, []);

  const login = async (username, password) => {
    const users = await getUsersFromStorage();
    let u = users.find(
      (x) => String(x.username).toLowerCase() === String(username).toLowerCase() && x.password === password
    );
    // إذا المستخدم قديم (super بدل super_admin) نقبل الدخول
    if (!u && String(username).toLowerCase() === 'super_admin' && password === 'super_admin') {
      const legacy = users.find((x) => String(x.username).toLowerCase() === 'super' && x.role === 'super_admin');
      if (legacy) u = { ...legacy, username: 'super_admin', password: 'super_admin', name: legacy.name || 'مدير عام (كامل الصلاحيات)' };
    }
    // إذا البيانات المحفوظة قديمة (مثلاً فيها emp1 بدل employee) نقبل الحسابات الافتراضية
    if (!u) {
      u = DEFAULT_USERS.find(
        (x) => String(x.username).toLowerCase() === String(username).toLowerCase() && x.password === password
      );
    }
    if (!u) return false;
    const { password: _, ...safeUser } = u;
    setUser(safeUser);
    setStoredUser(safeUser);
    return true;
  };

  const logout = () => {
    setUser(null);
    setStoredUser(null);
  };

  const isAdmin = Boolean(user && (user.role === 'super_admin' || user.role === 'admin'));
  const isSuperAdmin = user?.role === 'super_admin';
  const isSupervisor = user?.role === 'supervisor' || isAdmin;
  const isEmployee = user?.role === 'employee';

  return (
    <AuthContext.Provider
      value={{
        user,
        ready,
        login,
        logout,
        isAdmin,
        isSuperAdmin,
        isSupervisor,
        isEmployee,
        role: user?.role ?? null,
        canManageUsers: isAdmin,
        canManageDepartments: isAdmin,
        canManageProducts: isAdmin,
        canAssignTasks: isSupervisor,
        canEditProductSelection: isEmployee,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
