import React, { createContext, useContext, useState, useEffect } from 'react';
import { loadDataFromStorage, saveDataToStorage } from '../utils/appStorage';
import { DEFAULT_ROLE_PERMISSIONS } from '../constants/roles';
import { authApi, adminApi, saveToken, clearToken, getToken, extractApiErrorMessage } from '../utils/api';
import { normalizeProfileFields } from '../utils/textEncoding';

const STORAGE_KEY = 'ghuraab_admin';

const AuthContext = createContext(null);

function normalizeStoredUser(user) {
  if (!user) return null;
  return normalizeProfileFields(user);
}

function mergeSessionFromServer(stored, server) {
  if (!stored) return stored;
  if (!server || typeof server !== 'object') return normalizeStoredUser(stored);

  const src = server.user && typeof server.user === 'object' ? server.user : server;
  const merged = normalizeProfileFields({
    ...stored,
    name: src.name ?? stored.name,
    email: src.email ?? stored.email,
    phone: src.phone ?? src.mobile ?? stored.phone ?? stored.mobile,
    mobile: src.mobile ?? src.phone ?? stored.mobile ?? stored.phone,
    role: server.role ?? stored.role,
  });

  if (server.permissions && typeof server.permissions === 'object') {
    merged.permissions = normalizeServerPermissions(server.permissions);
  }

  return merged;
}

function getStoredUser() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    return normalizeStoredUser(data?.user ?? null);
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
  { id: '1', username: 'super_admin', password: 'super_admin', role: 'super_admin', name: 'مدير عام (كامل الصلاحيات)', departmentId: null,    email: 'super_admin@gharab.com' },
  { id: '2', username: 'admin',       password: 'admin',       role: 'admin',       name: 'مدير',                        departmentId: null,    email: 'admin@gharab.com' },
  { id: '3', username: 'supervisor',  password: 'supervisor',  role: 'supervisor',  name: 'مشرف',                        departmentId: null,    email: 'supervisor@gharab.com' },
  { id: '4', username: 'employee',    password: 'employee',    role: 'employee',    name: 'موظف',                        departmentId: 'dept1', email: 'employee@gharab.com' },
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

/** يطابق effectivePermissionsMap من الباكند: فقط true الصريح */
function normalizeServerPermissions(obj) {
  if (!obj || typeof obj !== 'object') return {};
  return Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, v === true]));
}

async function fetchEmployessSessionFromServer() {
  try {
    return await adminApi.me();
  } catch {
    return null;
  }
}

function resolvePermissions(roleId, roles) {
  // نحاول نطابق الدور إما بالـ id أو بالـ name (لدعم الأدوار المخصّصة مثل "مدربين التسويق")
  const roleObj = roles.find(
    (r) => r.id === roleId || r.name === roleId || String(r.id) === String(roleId)
  );
  // Merge defaults (إن وُجدت) مع صلاحيات الدور المخزّنة
  const base = DEFAULT_ROLE_PERMISSIONS[roleId] || {};
  const perms = { ...base, ...(roleObj?.permissions || {}) };
  // Normalize: ONLY boolean true counts as granted.
  // This prevents cases like "false" (string) being treated as truthy.
  return Object.fromEntries(Object.keys(perms).map((k) => [k, perms[k] === true]));
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  /** يتزامن مع localStorage — لإظهار تنبيه التطوير عند جلسة ظاهرة بدون JWT */
  const [apiJwtPresent, setApiJwtPresent] = useState(() => !!getToken()?.token?.trim());

  useEffect(() => {
    setApiJwtPresent(!!getToken()?.token?.trim());
  }, [user]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const stored = getStoredUser();
      const tok = getToken();
      const hasValidToken = !!(tok?.token && String(tok.token).trim());
      if (stored && !hasValidToken && import.meta.env.PROD) {
        clearToken();
        setStoredUser(null);
        setUser(null);
        if (!cancelled) setReady(true);
        return;
      }
      if (stored && hasValidToken) {
        const server = await fetchEmployessSessionFromServer();
        if (!cancelled) {
          const merged = server ? mergeSessionFromServer(stored, server) : normalizeStoredUser(stored);
          setUser(merged);
          setStoredUser(merged);
        }
      } else if (!cancelled) {
        setUser(stored);
      }
      if (!cancelled) setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const login = async (email, password) => {
    // أولاً: حاول عبر الـ API الحقيقي
    try {
      const res = await authApi.login(email, password);
      const accessToken = res?.access_token || res?.token;
      if (!accessToken || typeof accessToken !== 'string' || !accessToken.trim()) {
        return false;
      }
      saveToken(accessToken, res?.guard);
      setApiJwtPresent(true);
      let fullUser = normalizeProfileFields({
        id: String(res.user.id),
        name: res.user.name,
        email: res.user.email,
        phone: res.user.phone || '',
        role: res.role,
        guard: res.guard,
        permissions: {},
      });
      const server = await fetchEmployessSessionFromServer();
      if (server) {
        fullUser = mergeSessionFromServer(fullUser, server);
      } else {
        const { roles } = await getUsersAndRolesFromStorage();
        fullUser.permissions = resolvePermissions(res.role, roles);
      }
      setUser(fullUser);
      setStoredUser(fullUser);
      return true;
    } catch (apiErr) {
      if (apiErr?.status && apiErr.status !== 0) return false;
    }

    // بيانات محلية فقط في وضع التطوير وعند فشل الاتصال بالخادم (بدون توكن = لا تستدعي مسارات محمية)
    if (!import.meta.env.DEV) return false;

    // Fallback للبيانات المحلية عند انقطاع الشبكة
    const { users, roles } = await getUsersAndRolesFromStorage();
    let u = users.find(
      (x) => x.password === password &&
        (String(x.email || '').toLowerCase() === String(email).toLowerCase() ||
         String(x.username || '').toLowerCase() === String(email).toLowerCase())
    );
    if (!u) {
      u = DEFAULT_USERS.find(
        (x) => x.password === password &&
          (String(x.email || '').toLowerCase() === String(email).toLowerCase() ||
           String(x.username || '').toLowerCase() === String(email).toLowerCase())
      );
    }
    if (!u) return false;
    const { password: _, ...safeUser } = u;
    const permissions = resolvePermissions(safeUser.role, roles);
    const fullUser = { ...safeUser, permissions };
    clearToken();
    setApiJwtPresent(false);
    setUser(fullUser);
    setStoredUser(fullUser);
    return true;
  };

  const logout = async () => {
    try { await authApi.logout(); } catch (_) {}
    clearToken();
    setApiJwtPresent(false);
    setUser(null);
    setStoredUser(null);
    // بعد الخروج: لا نترك المستخدم داخل لوحة الإدارة (وضع التطوير قد يبقي UI ظاهراً بدون JWT)
    try {
      if (typeof window !== 'undefined' && !window.location.pathname.includes('/admin/login')) {
        window.location.href = '/admin/login';
      }
    } catch (_) {}
  };

  // تحديث صلاحيات المستخدم الحالي من الأدوار المحلية (المزامنة مع أدوار الـ API تتم من AdminDashboard)
  const refreshPermissions = async () => {
    if (!user) return;
    const tok = getToken();
    if (tok?.token) {
      const server = await fetchEmployessSessionFromServer();
      if (server) {
        const updated = mergeSessionFromServer(user, server);
        setUser(updated);
        setStoredUser(updated);
        return;
      }
    }
    const { roles } = await getUsersAndRolesFromStorage();
    const permissions = resolvePermissions(user.role, roles);
    const updated = { ...user, permissions };
    setUser(updated);
    setStoredUser(updated);
  };

  // Password reset (server-first, with dev fallback when API is down)
  const requestPasswordResetCode = async (email) => {
    try {
      await authApi.passwordSendCode(email);
      return true;
    } catch (apiErr) {
      // DEV fallback only when server is unreachable
      if (!import.meta.env.DEV) return false;
      if (apiErr?.status && apiErr.status !== 0) return false;
      return true;
    }
  };

  const verifyPasswordResetCode = async (email, code) => {
    try {
      const res = await authApi.passwordVerifyCode(email, code);
      return res?.reset_token || '';
    } catch (apiErr) {
      if (!import.meta.env.DEV) return '';
      if (apiErr?.status && apiErr.status !== 0) return '';
      // dev mock (matches AdminLogin flow if API is down)
      return '';
    }
  };

  const resetPassword = async (email, resetToken, newPassword) => {
    try {
      await authApi.passwordReset(email, resetToken, newPassword);
      return { ok: true };
    } catch (apiErr) {
      const msg = extractApiErrorMessage(apiErr, '');
      if (msg) return { ok: false, message: msg };
      // DEV fallback: update local storage users if API is down
      if (!import.meta.env.DEV) return { ok: false };
      if (apiErr?.status && apiErr.status !== 0) return { ok: false };
      try {
        const data = await loadDataFromStorage();
        const users = Array.isArray(data?.users) ? data.users : DEFAULT_USERS;
        const idx = users.findIndex(
          (x) =>
            String(x.email || '').toLowerCase() === String(email).toLowerCase() ||
            String(x.username || '').toLowerCase() === String(email).toLowerCase()
        );
        if (idx === -1) return { ok: false };
        const updated = users.map((u, i) => (i === idx ? { ...u, password: newPassword } : u));
        await saveDataToStorage({ ...data, users: updated });
        return { ok: true };
      } catch {
        return { ok: false };
      }
    }
  };

  // تحديث بيانات الملف الشخصي في الجلسة
  const updateProfile = (fields) => {
    const updated = normalizeProfileFields({ ...user, ...fields });
    setUser(updated);
    setStoredUser(updated);
  };

  const hasPermission = (key) => {
    if (!user) return false;
    // السوبر أدمن: كل الصلاحيات (مطابق للباكند Employess::hasPermission)
    if (user.role === 'super_admin') return true;
    // إذا الجلسة المخزّنة قديمة وما فيها permissions، نستخدم الافتراضي للدور
    if (!user.permissions) return DEFAULT_ROLE_PERMISSIONS[user.role]?.[key] === true;
    return user.permissions[key] === true;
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

  /** وضع التطوير فقط (DEV=false في npm run build — لا يُصدَر للمستخدمين على الإنتاج) */
  const devSessionWithoutApiToken = import.meta.env.DEV && Boolean(user) && !apiJwtPresent;

  return (
    <AuthContext.Provider value={{
      user,
      ready,
      devSessionWithoutApiToken,
      login,
      logout,
      refreshPermissions,
      requestPasswordResetCode,
      verifyPasswordResetCode,
      resetPassword,
      updateProfile,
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
