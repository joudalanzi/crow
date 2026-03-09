import React, { createContext, useContext, useState, useEffect } from 'react';
import { loadDataFromStorage } from '../utils/appStorage';
import { DEFAULT_ROLE_PERMISSIONS } from '../constants/roles';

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

const DEFAULT_USERS = [
  { id: '1', username: 'super_admin', password: 'super_admin', role: 'super_admin', name: 'مدير عام (كامل الصلاحيات)', departmentId: null },
  { id: '2', username: 'admin',       password: 'admin',       role: 'admin',       name: 'مدير',                        departmentId: null },
  { id: '3', username: 'supervisor',  password: 'supervisor',  role: 'supervisor',  name: 'مشرف',                        departmentId: null },
  { id: '4', username: 'employee',    password: 'employee',    role: 'employee',    name: 'موظف',                        departmentId: 'dept1' },
];

const DEFAULT_ROLES = [
  { id: 'super_admin', name: 'مدير عام',  permissions: { ...DEFAULT_ROLE_PERMISSIONS.super_admin } },
  { id: 'admin',       name: 'مدير',       permissions: { ...DEFAULT_ROLE_PERMISSIONS.admin } },
  { id: 'supervisor',  name: 'مشرف',       permissions: { ...DEFAULT_ROLE_PERMISSIONS.supervisor } },
  { id: 'employee',    name: 'موظف',       permissions: { ...DEFAULT_ROLE_PERMISSIONS.employee } },
];

async function getUsersAndRolesFromStorage() {
  try {
    const data = await loadDataFromStorage();
    return {
      users: Array.isArray(data?.users) ? data.users : DEFAULT_USERS,
      roles: Array.isArray(data?.roles) && data.roles.length > 0 ? data.roles : DEFAULT_ROLES,
    };
  } catch (_) {
    return { users: DEFAULT_USERS, roles: DEFAULT_ROLES };
  }
}

function resolvePermissions(roleId, roles) {
  const roleObj = roles.find((r) => r.id === roleId);
  if (roleObj?.permissions) return roleObj.permissions;
  return DEFAULT_ROLE_PERMISSIONS[roleId] || {};
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setUser(getStoredUser());
    setReady(true);
  }, []);

  const login = async (username, password) => {
    const { users, roles } = await getUsersAndRolesFromStorage();
    let u = users.find(
      (x) => String(x.username).toLowerCase() === String(username).toLowerCase() && x.password === password
    );
    if (!u && String(username).toLowerCase() === 'super_admin' && password === 'super_admin') {
      const legacy = users.find((x) => String(x.username).toLowerCase() === 'super' && x.role === 'super_admin');
      if (legacy) u = { ...legacy, username: 'super_admin', password: 'super_admin', name: legacy.name || 'مدير عام (كامل الصلاحيات)' };
    }
    if (!u) {
      u = DEFAULT_USERS.find(
        (x) => String(x.username).toLowerCase() === String(username).toLowerCase() && x.password === password
      );
    }
    if (!u) return false;
    const { password: _, ...safeUser } = u;
    const permissions = resolvePermissions(safeUser.role, roles);
    const fullUser = { ...safeUser, permissions };
    setUser(fullUser);
    setStoredUser(fullUser);
    return true;
  };

  const logout = () => {
    setUser(null);
    setStoredUser(null);
  };

  // تحديث صلاحيات المستخدم الحالي (يُستدعى بعد تعديل الأدوار)
  const refreshPermissions = async () => {
    if (!user) return;
    const { roles } = await getUsersAndRolesFromStorage();
    const permissions = resolvePermissions(user.role, roles);
    const updated = { ...user, permissions };
    setUser(updated);
    setStoredUser(updated);
  };

  const hasPermission = (key) => {
    if (!user) return false;
    // إذا الجلسة المخزّنة قديمة وما فيها permissions، نستخدم الافتراضي للدور
    if (!user.permissions) return Boolean(DEFAULT_ROLE_PERMISSIONS[user.role]?.[key]);
    return Boolean(user.permissions[key]);
  };

  // Derived booleans للتوافق مع الكود الحالي — تعتمد الآن على hasPermission
  const isAdmin       = hasPermission('bookings.edit') && hasPermission('users.view');
  const isSuperAdmin  = user?.role === 'super_admin';
  const isSupervisor  = hasPermission('tasks.add');
  const isEmployee    = user?.role === 'employee';

  const canManageUsers        = hasPermission('users.view');
  const canManageDepartments  = hasPermission('departments.view');
  const canManageProducts     = hasPermission('products.view');
  const canAssignTasks        = hasPermission('tasks.add');
  const canEditProductSelection = hasPermission('resources.book');

  return (
    <AuthContext.Provider value={{
      user,
      ready,
      login,
      logout,
      refreshPermissions,
      hasPermission,
      isAdmin,
      isSuperAdmin,
      isSupervisor,
      isEmployee,
      role: user?.role ?? null,
      canManageUsers,
      canManageDepartments,
      canManageProducts,
      canAssignTasks,
      canEditProductSelection,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
