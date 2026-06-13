/** يطابق مرجع الدور (id أو name) مع كائن دور من القائمة */
export function findRole(roles, roleRef) {
  if (roleRef == null || roleRef === '') return null;
  const ref = String(roleRef);
  return (
    (roles || []).find(
      (r) =>
        r &&
        (String(r.id) === ref ||
          String(r.name) === ref ||
          r.id === roleRef ||
          r.name === roleRef)
    ) || null
  );
}

/** يحوّل استجابة API للموظف إلى اسم دور موحّد (مثل supervisor) */
export function resolveApiEmployeeRole(e, roles = []) {
  if (!e || typeof e !== 'object') return e?.is_admin ? 'admin' : 'employee';

  if (e.role && typeof e.role === 'object') {
    const name = e.role.name || e.role.slug;
    if (name) return String(name);
    if (e.role.id != null) {
      const found = findRole(roles, e.role.id);
      if (found?.name) return String(found.name);
    }
  }

  if (typeof e.role === 'string' && e.role.trim()) {
    const raw = e.role.trim();
    if (!/^\d+$/.test(raw)) return raw;
    const found = findRole(roles, raw);
    if (found?.name) return String(found.name);
    return raw;
  }

  if (typeof e.role_name === 'string' && e.role_name.trim()) {
    return e.role_name.trim();
  }

  if (e.role_id != null) {
    const found = findRole(roles, e.role_id);
    if (found?.name) return String(found.name);
    return String(e.role_id);
  }

  return e.is_admin ? 'admin' : 'employee';
}

/** من يدير الأقسام (إضافة/تعديل) يحتاج قائمة المشرفين دون اشتراط users.view */
export function needsDepartmentSupervisorList(hasPermission) {
  if (typeof hasPermission !== 'function') return false;
  return hasPermission('departments.add') || hasPermission('departments.edit');
}

import { fixUtf8Mojibake } from './textEncoding';

/** تحويل سجل موظف من API إلى شكل الواجهة */
export function mapApiEmployeeRecord(e, roles = []) {
  return {
    id: String(e.id),
    name: fixUtf8Mojibake(e.name || ''),
    email: e.email || '',
    mobile: e.phone || '',
    role: resolveApiEmployeeRole(e, roles),
    password: '',
    departmentId: e.department_id ? String(e.department_id) : null,
    username: e.email,
  };
}

/** هل المستخدم مشرف؟ يدعم اسم الدور أو رقم الدور من API */
export function isSupervisorUser(u, roles = []) {
  if (!u) return false;
  const r = String(u.role || '').toLowerCase();
  if (r === 'supervisor') return true;
  const roleObj = findRole(roles, u.role);
  return String(roleObj?.name || '').toLowerCase() === 'supervisor';
}
