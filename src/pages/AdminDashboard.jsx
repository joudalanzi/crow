import React, { useState, useRef, useEffect, useLayoutEffect, useId, useMemo } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useAppData, mapApiBooking, mapApiComment, mapApiSupportRequest, mapApiTask } from '../context/AppDataContext';
import { compressAndReadAsDataUrl } from '../utils/imageStorage';
import { TASK_STATUS, TASK_STATUS_LABELS, TASK_STATUS_NEXT, ROLE_LABELS, ALL_PERMISSIONS, PERMISSION_GROUPS } from '../constants/roles';
import { adminApi, employeeApi, supervisorApi, superAdminApi, getToken, extractApiErrorMessage } from '../utils/api';
import { isSupervisorUser, mapApiEmployeeRecord, needsDepartmentSupervisorList } from '../utils/userRoles';
import {
  deriveBookingLastUpdates,
  deriveBookingLastUpdateAt,
  formatRelativeTimeAr,
  getBookingStatusLabel,
  bookingStatusBadgeClass,
} from '../utils/bookingDisplay';
import { bookingStatusToApi } from '../utils/bookingStatusBridge';
import { isEmployeeAvailableForWindow, validateEmployeesForProposedTask } from '../utils/employeeTaskAvailability';
import styles from './AdminDashboard.module.css';
import BookingRegistryTab from './BookingRegistryTab';
import SeoTab from './SeoTab';
import SurveyAdminTab from './SurveyAdminTab';
import AttendanceAdminTab from './AttendanceAdminTab';
import SeoPagePanel from '../components/SeoPagePanel';
import ServicesSectionPanel from '../components/ServicesSectionPanel';
import BlogSectionPanel from '../components/BlogSectionPanel';
import CrowdsModal from '../components/CrowdsModal';
import GoogleCalendarConnect from '../components/GoogleCalendarConnect';
import { normalizeProfileFields } from '../utils/textEncoding';
import { visibleSystemInterfaces } from '../constants/systemInterfaces';

const GOOGLE_CALENDAR_URL = 'https://calendar.google.com/calendar/u/0/r';

// --- المشاريع = قائمة الحجوزات (بدون قسم المهام المنفصل).
function getTabs(role, permissions = {}) {
  const has = (key) => Boolean(permissions[key]);
  const tabs = [];
  if (has('bookings.registry')) {
    tabs.push({ id: 'bookingRegistry', label: 'سجل الحجوزات' });
  }
  if (has('bookings.view') || has('bookings.viewAssigned')) {
    tabs.push({
      id: 'projects',
      label: has('bookings.view') ? 'المشاريع' : 'مشاريعي',
    });
  }
  // خدمات نموذج الحجز (قائمة مستقلة)
  if (has('booking_services.view'))    tabs.push({ id: 'bookingServices', label: 'خدمات الحجز' });
  if (has('seo.view') || has('blog.view') || has('services.view')) {
    tabs.push({ id: 'seo', label: 'واجهات النظام' });
  }
  if (has('departments.view')) tabs.push({ id: 'departments', label: 'الأقسام' });
  if (has('products.view'))    tabs.push({ id: 'products',    label: 'المنتجات' });
  tabs.push({ id: 'notifications', label: 'الإشعارات' });
  if (has('users.view'))       tabs.push({ id: 'employees',   label: 'الموظفين' });
  // تبويب الأدوار: من يملك permissions.edit (الباكند يسمح بسوبر أدمن أو من لهم هذه الصلاحية)
  if (has('permissions.edit')) {
    tabs.push({ id: 'roles', label: 'الأدوار' });
  }
  if (has('bookings.view') || has('bookings.viewAssigned')) {
    tabs.push({ id: 'googleCalendar', label: 'Google Calendar', isSidebarLink: true });
  }
  return tabs;
}

/**
 * حالات المشروع (واجهة؛ الباكند يكمّل لاحقاً).
 * بدون «مؤكد» — نفس المعنى يُغطّى بـ مكتمل.
 */
const NOTIFICATION_TYPE_LABELS = {
  task_created: 'مهمة',
  task_updated: 'تحديث مهمة',
  task_deleted: 'حذف مهمة',
  task_deleted_notice: 'حذف مهمة',
  task_assigned: 'تعيين',
  task_updated_notice: 'تحديث مهمة',
  task_comment: 'تعليق',
  comment_task: 'تعليق',
  comment_created: 'تعليق',
  comment_updated: 'تعليق',
  comment_deleted: 'تعليق',
  taskfile_created: 'ملف مهمة',
  taskfile_updated: 'ملف مهمة',
  taskfile_deleted: 'ملف مهمة',
  booking_created: 'مشروع',
  booking_updated: 'مشروع',
  booking_deleted: 'حذف مشروع',
  booking_deleted_notice: 'حذف مشروع',
  project_created: 'مشروع داخلي',
  project_updated: 'مشروع داخلي',
  project_deleted: 'مشروع داخلي',
  project_manager_notice: 'مشروع (مدير)',
  employess_created: 'موظف',
  employess_updated: 'موظف',
  employess_deleted: 'موظف',
  department_created: 'قسم',
  department_updated: 'قسم',
  department_deleted: 'قسم',
  product_created: 'منتج',
  product_updated: 'منتج',
  product_deleted: 'منتج',
  role_created: 'دور',
  role_updated: 'دور',
  role_deleted: 'دور',
  role_permissions_updated: 'صلاحيات دور',
  event_created: 'فعالية',
  event_updated: 'فعالية',
  event_deleted: 'فعالية',
  service_created: 'خدمة',
  service_updated: 'خدمة',
  service_deleted: 'خدمة',
  blogpost_created: 'مقال',
  blogpost_updated: 'مقال',
  blogpost_deleted: 'مقال',
  supportrequest_created: 'طلب دعم',
  supportrequest_updated: 'طلب دعم',
  supportrequest_deleted: 'طلب دعم',
  galleryimage_created: 'معرض أعمال',
  galleryimage_updated: 'معرض أعمال',
  galleryimage_deleted: 'معرض أعمال',
  serviceeventimage_created: 'صورة فعالية',
  serviceeventimage_updated: 'صورة فعالية',
  serviceeventimage_deleted: 'صورة فعالية',
  productbooking_created: 'حجز منتج',
  productbooking_updated: 'حجز منتج',
  productbooking_deleted: 'حجز منتج',
  audit: 'سجل',
};

/** تسميات حقول meta القادمة من الـ API (بدل عرض JSON خام) */
const NOTIFICATION_META_LABELS = {
  task_id: 'رقم المهمة',
  booking_id: 'رقم المشروع (الحجز)',
  comment_id: 'رقم التعليق',
  project_id: 'رقم المشروع الداخلي',
  employee_id: 'رقم الموظف',
  department_id: 'رقم القسم',
  product_id: 'رقم المنتج',
  role_id: 'رقم الدور',
  event_id: 'رقم الفعالية',
  service_id: 'رقم الخدمة',
  blog_post_id: 'رقم المقال',
  support_request_id: 'رقم طلب الدعم',
  gallery_image_id: 'رقم صورة المعرض',
  service_event_image_id: 'رقم صورة الفعالية',
  task_file_id: 'رقم الملف',
  product_booking_id: 'رقم حجز المنتج',
  model: 'النوع',
  event: 'الحدث',
  permission_names: 'الصلاحيات',
  record_id: 'المعرّف',
};

const STATUS_OPTIONS_BOOKING = [
  { value: 'pending', label: 'قيد المراجعة' },
  { value: 'in_progress', label: 'قيد التنفيذ' },
  { value: 'completed', label: 'مكتمل' },
  { value: 'cancelled', label: 'ملغي' },
];

const BOOKING_COMPLETION_PLEDGE_TEXT =
  'أتعهد بأني أنهيت العمل على هذا المشروع، وأنني أعدت جميع الأدوات والمعدات والمنتجات التي استخدمتها خلاله إلى مكانها المخصص، وبحالة سليمة وجيدة، دون تلف أو نقص ناتج عن إهمال أو سوء استخدام من طرفي. وأتحمل مسؤولية أي مخالفة لذلك.';

const BOOKING_APPROVAL_PLEDGE_TEXT =
  'أقر باستلام جميع الأدوات والمعدات والمنتجات المرتبطة بهذا المشروع، والتحقق من إعادتها بحالة سليمة ومطابقة لحالتها عند التسليم، دون تلف أو نقص يُعزى لسوء الاستخدام أو الإهمال. وباعتمادي هذا المشروع كمكتمل، أوافق على إرجاع هذه الموارد إلى المخزون لتصبح متاحة للحجز.';

function displayBookingField(v) {
  if (v == null) return '—';
  const s = String(v).trim();
  return s || '—';
}

/** مقارنة حجزين (شكل الواجهة) لاستخراج الحقول التي تغيّرت — لسجل «آخر تحديث للمشروع». */
function buildBookingFieldDiffs(prev, next, statusOptions) {
  if (!prev || !next) return [];
  const rows = [];
  const same = (a, b) => displayBookingField(a) === displayBookingField(b);

  if (!same(prev.status, next.status)) {
    rows.push({
      field: 'الحالة',
      fromLabel: getBookingStatusLabel(prev.status, statusOptions),
      toLabel: getBookingStatusLabel(next.status, statusOptions),
    });
  }
  if (!same(prev.name, next.name)) {
    rows.push({
      field: 'الاسم',
      fromLabel: displayBookingField(prev.name),
      toLabel: displayBookingField(next.name),
    });
  }
  if (!same(prev.subject, next.subject)) {
    rows.push({
      field: 'الخدمة',
      fromLabel: displayBookingField(prev.subject),
      toLabel: displayBookingField(next.subject),
    });
  }
  if (!same(prev.dateFrom, next.dateFrom)) {
    rows.push({
      field: 'تاريخ البداية',
      fromLabel: displayBookingField(prev.dateFrom),
      toLabel: displayBookingField(next.dateFrom),
    });
  }
  if (!same(prev.dateTo, next.dateTo)) {
    rows.push({
      field: 'تاريخ النهاية',
      fromLabel: displayBookingField(prev.dateTo),
      toLabel: displayBookingField(next.dateTo),
    });
  }
  if (!same(prev.time, next.time)) {
    rows.push({
      field: 'الوقت',
      fromLabel: displayBookingField(prev.time),
      toLabel: displayBookingField(next.time),
    });
  }
  if (!same(prev.message, next.message)) {
    rows.push({
      field: 'الملاحظة',
      fromLabel: displayBookingField(prev.message),
      toLabel: displayBookingField(next.message),
    });
  }
  const prevContact = displayBookingField(prev.mobile || prev.email);
  const nextContact = displayBookingField(next.mobile || next.email);
  if (prevContact !== nextContact) {
    rows.push({
      field: 'التواصل',
      fromLabel: prevContact,
      toLabel: nextContact,
    });
  }
  return rows;
}

/** معرّف المشروع (الحجز) المرتبط بمهمة — لسجل «آخر تحديث» عند حجز/إلغاء منتج */
function bookingIdFromTaskId(tasks, taskId) {
  const t = (tasks || []).find((x) => String(x.id) === String(taskId));
  return t?.bookingId != null ? String(t.bookingId) : null;
}

const MAX_PROJECT_ACTIVITY = 60;

/** دمج حدث جديد في بداية قائمة نشاط المشروع */
function pushActivityEntry(prev, bookingId, entry) {
  const bid = String(bookingId);
  const list = Array.isArray(prev[bid]) ? [...prev[bid]] : [];
  list.unshift({
    at: entry.at || new Date().toISOString(),
    byName: entry.byName || '—',
    changes: Array.isArray(entry.changes) ? entry.changes : [],
    optimistic: Boolean(entry.optimistic),
  });
  return { ...prev, [bid]: list.slice(0, MAX_PROJECT_ACTIVITY) };
}

/** بعد نجاح السيرفر: إزالة أول حدث متفائل ثم إضافة النسخة النهائية (أو دمج التغييرات) */
function replaceOrMergeOptimisticActivity(prev, bookingId, { at, byName, changes }) {
  const bid = String(bookingId);
  const list = Array.isArray(prev[bid]) ? [...prev[bid]] : [];
  const optimisticSnap = list[0]?.optimistic ? list[0] : null;
  if (list[0]?.optimistic) list.shift();
  const finalChanges = changes.length ? changes : optimisticSnap?.changes || [];
  if (!finalChanges.length) return { ...prev, [bid]: list };
  return pushActivityEntry({ ...prev, [bid]: list }, bid, {
    at,
    byName,
    changes: finalChanges,
  });
}

function removeOptimisticHead(prev, bookingId) {
  const bid = String(bookingId);
  const list = Array.isArray(prev[bid]) ? [...prev[bid]] : [];
  if (list[0]?.optimistic) list.shift();
  return { ...prev, [bid]: list };
}

/** رسائل سجل النشاط لتعيين الموظفين — إضافة / إزالة / استبدال / تعديل مختلط */
function buildEmployeeAssignmentActivityRows(prevIds, nextIds, nameOf) {
  const prevSet = new Set(prevIds.map(String));
  const nextSet = new Set(nextIds.map(String));
  const added = nextIds.filter((id) => !prevSet.has(String(id)));
  const removed = prevIds.filter((id) => !nextSet.has(String(id)));
  const names = (ids) => ids.map((id) => nameOf(id)).join('، ') || '—';

  if (added.length === 0 && removed.length === 0) return [];

  const oneForOneSwap =
    prevIds.length === 1 &&
    nextIds.length === 1 &&
    added.length === 1 &&
    removed.length === 1 &&
    String(added[0]) !== String(removed[0]);

  if (oneForOneSwap) {
    return [
      {
        field: 'تعيين الموظفين',
        fromLabel: '—',
        toLabel: `تم تغيير الموظف المعيّن من «${names(removed)}» إلى «${names(added)}»`,
      },
    ];
  }

  if (added.length && removed.length) {
    return [
      {
        field: 'تعيين الموظفين',
        fromLabel: '—',
        toLabel: `تم تحديث تعيين الموظفين: تم إضافة ${names(added)}؛ تم إزالة ${names(removed)}`,
      },
    ];
  }

  if (added.length) {
    const toLabel =
      added.length === 1
        ? `تم إضافة «${names(added)}» إلى المشروع`
        : `تم إضافة الموظفين التاليين إلى المشروع: ${names(added)}`;
    return [{ field: 'تعيين الموظفين', fromLabel: '—', toLabel }];
  }

  const toLabel =
    removed.length === 1
      ? `تم إزالة «${names(removed)}» من المشروع`
      : `تم إزالة الموظفين التاليين من المشروع: ${names(removed)}`;
  return [{ field: 'تعيين الموظفين', fromLabel: '—', toLabel }];
}

function buildTaskFieldDiffs(prev, next, nameOfUser) {
  const nf = displayBookingField;
  const nameOf = typeof nameOfUser === 'function' ? nameOfUser : (id) => String(id);
  if (!prev || !next) return [];
  const rows = [];
  if (nf(prev.name) !== nf(next.name)) {
    rows.push({ field: 'اسم المهمة', fromLabel: nf(prev.name), toLabel: nf(next.name) });
  }
  if (nf(prev.description) !== nf(next.description)) {
    rows.push({ field: 'وصف المهمة', fromLabel: nf(prev.description), toLabel: nf(next.description) });
  }
  if (nf(prev.status) !== nf(next.status)) {
    rows.push({
      field: 'حالة المهمة',
      fromLabel: TASK_STATUS_LABELS[prev.status] || nf(prev.status),
      toLabel: TASK_STATUS_LABELS[next.status] || nf(next.status),
    });
  }
  if (nf(prev.startDate) !== nf(next.startDate)) {
    rows.push({ field: 'تاريخ البدء', fromLabel: nf(prev.startDate), toLabel: nf(next.startDate) });
  }
  if (nf(prev.endDate) !== nf(next.endDate)) {
    rows.push({ field: 'تاريخ الانتهاء', fromLabel: nf(prev.endDate), toLabel: nf(next.endDate) });
  }
  if (nf(prev.time) !== nf(next.time)) {
    rows.push({ field: 'وقت المهمة', fromLabel: nf(prev.time), toLabel: nf(next.time) });
  }
  if (nf(prev.timeEnd) !== nf(next.timeEnd)) {
    rows.push({ field: 'نهاية وقت المهمة', fromLabel: nf(prev.timeEnd), toLabel: nf(next.timeEnd) });
  }
  const prevIds = [
    ...new Set(
      [...(Array.isArray(prev.assignedEmployeeIds) ? prev.assignedEmployeeIds : []), prev.assignedEmployeeId].filter(
        Boolean
      )
    ),
  ].map(String);
  const nextIds = [
    ...new Set(
      [...(Array.isArray(next.assignedEmployeeIds) ? next.assignedEmployeeIds : []), next.assignedEmployeeId].filter(
        Boolean
      )
    ),
  ].map(String);
  const prevKey = [...prevIds].sort().join('|');
  const nextKey = [...nextIds].sort().join('|');
  if (prevKey !== nextKey) {
    rows.push(...buildEmployeeAssignmentActivityRows(prevIds, nextIds, nameOf));
  }
  return rows;
}

function inferBookingType(subject = '') {
  const s = (subject || '').toLowerCase();
  if (s.includes('تصوير')) return 'photography';
  if (s.includes('مؤتمر') || s.includes('معرض') || s.includes('فعالية')) return 'event';
  if (s.includes('سوشال') || s.includes('social')) return 'social';
  return '';
}

/** تحويل أي تاريخ إلى yyyy-MM-dd لـ input type="date" */
function toDateOnly(val) {
  if (!val) return '';
  const s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

/** صف افتراضي في جدول «كل موظف» من حقول المهمة العامة */
function defaultEmployeeScheduleRow(f) {
  return {
    startDate: f.startDate || '',
    endDate: f.endDate || '',
    time: f.time || '',
    timeEnd: f.timeEnd || '',
  };
}

/** نافذة التوفر/الحفظ لموظف محدد (جدول لكل موظف أو الحقول العامة إن لم يُحدد أحد) */
function proposedForEmployeeFromTaskForm(f, employeeId) {
  const sid = String(employeeId);
  const hasMulti = Array.isArray(f.assignedEmployeeIds) && f.assignedEmployeeIds.length > 0;
  const es = f.employeeSchedules?.[sid] ?? f.employeeSchedules?.[employeeId];
  if (hasMulti && es) {
    return {
      startDate: es.startDate || '',
      endDate: es.endDate || es.startDate || '',
      time: es.time || '',
      timeEnd: es.timeEnd || '',
    };
  }
  return {
    startDate: f.startDate || '',
    endDate: f.endDate || '',
    time: f.time || '',
    timeEnd: f.timeEnd || '',
  };
}

/** التاريخ + الوقت (بداية/نهاية) إلزاميان قبل حفظ المهمة */
function validateTaskDateTimeRequired(taskForm, getEmployeeLabel, shouldRequireScheduleForEmployee) {
  const ids = Array.isArray(taskForm?.assignedEmployeeIds)
    ? taskForm.assignedEmployeeIds.filter((x) => /^\d+$/.test(String(x)))
    : [];
  const who = (id) => (typeof getEmployeeLabel === 'function' ? getEmployeeLabel(id) : `#${id}`);
  if (ids.length > 0) {
    for (const id of ids) {
      if (typeof shouldRequireScheduleForEmployee === 'function' && !shouldRequireScheduleForEmployee(id)) {
        continue;
      }
      const p = proposedForEmployeeFromTaskForm(taskForm, id);
      if (!toDateOnly(p.startDate)) {
        return { ok: false, message: `حدد «من تاريخ» للموظف ${who(id)}.` };
      }
      if (!toDateOnly(p.endDate || p.startDate)) {
        return { ok: false, message: `حدد «إلى تاريخ» للموظف ${who(id)}.` };
      }
      if (!String(p.time || '').trim()) {
        return { ok: false, message: `حدد «من وقت» للموظف ${who(id)}.` };
      }
      if (!String(p.timeEnd || '').trim()) {
        return { ok: false, message: `حدد «إلى وقت» للموظف ${who(id)}.` };
      }
    }
    return { ok: true };
  }
  if (!toDateOnly(taskForm.startDate)) {
    return { ok: false, message: 'حدد تاريخ البداية للمهمة.' };
  }
  if (!toDateOnly(taskForm.endDate || taskForm.startDate)) {
    return { ok: false, message: 'حدد تاريخ النهاية للمهمة.' };
  }
  if (!String(taskForm.time || '').trim()) {
    return { ok: false, message: 'حدد وقت البداية للمهمة.' };
  }
  if (!String(taskForm.timeEnd || '').trim()) {
    return { ok: false, message: 'حدد وقت النهاية للمهمة.' };
  }
  return { ok: true };
}

/** غلاف يجعل النقر في أي مكان على الحقل يفتح منتقي التاريخ/الوقت */
function DateTimeClickWrap({ children, className = '' }) {
  const ref = useRef(null);
  const openPicker = (e) => {
    const el = ref.current;
    if (!el) return;
    if (e.target !== el) e.preventDefault();
    el.focus();
    if (typeof el.showPicker === 'function') {
      try { el.showPicker(); } catch (_) {}
    }
  };
  const child = React.Children.only(children);
  return (
    <div className={className} onClick={openPicker} style={{ display: 'block', cursor: 'pointer' }}>
      {React.cloneElement(child, { ref })}
    </div>
  );
}

/** استخراج رسالة الخطأ من استجابة الـ API لعرضها للمستخدم */
function getApiError(err, fallback = 'حدث خطأ، جرّب لاحقاً') {
  const data = err?.response?.data ?? err?.data ?? {};
  if (data?.message) return data.message;
  if (data?.errors && typeof data.errors === 'object') {
    const first = Object.values(data.errors).flat().filter(Boolean)[0];
    return first || fallback;
  }
  return fallback;
}

function httpStatus(err) {
  if (err == null) return undefined;
  return err.status ?? err.response?.status;
}

/** مطابقة معرف الدور رغم اختلاف النوع (رقم مقابل نص) — تجنب فشل الحفظ صامتاً */
function sameRoleId(a, b) {
  return String(a) === String(b);
}

/** لا نُظهر للمستخدم رسائل 403/404 — الواجهة مُخفاة أصلاً حسب الصلاحية */
function silenceClientError(err) {
  const s = httpStatus(err);
  return s === 403 || s === 404;
}

function alertApiError(err, fallback) {
  if (silenceClientError(err)) return;
  alert(getApiError(err, fallback));
}

function alertFromResponse(err, fallback) {
  if (silenceClientError(err)) return;
  const data = err?.response?.data ?? err?.data ?? {};
  alert(data?.message || (data?.errors && Object.values(data.errors).flat()[0]) || fallback);
}

export default function AdminDashboard() {
  const {
    user,
    logout,
    role,
    canAssignTasks,
    canManageUsers,
    canManageDepartments,
    canManageProducts,
    isSuperAdmin,
    hasPermission,
    refreshPermissions,
    updateProfile,
    devSessionWithoutApiToken,
    requestPasswordResetCode,
    verifyPasswordResetCode,
    resetPassword,
  } = useAuth();
  const {
    services,
    setServices,
    articles,
    setArticles,
    bookings = [],
    setBookings,
    virtualEventsItems = [],
    setVirtualEventsItems,
    resources = [],
    setResources,
    departments = [],
    setDepartments,
    users = [],
    setUsers,
    tasks = [],
    setTasks,
    productSelections = [],
    setProductSelections,
    taskComments = [],
    setTaskComments,
    supportRequests = [],
    setSupportRequests,
    projectActivityLogById = {},
    setProjectActivityLogById,
    roles = [],
    setRoles,
    refreshFromAPI,
    refreshBookingsFromAPI,
    refreshEmployeesFromAPI,
    refreshBookingServicesFromAPI,
    bookingServiceOptions = [],
    setBookingServiceOptions,
  } = useAppData();
  const navigate = useNavigate();
  const tabs = getTabs(role, user?.permissions || {});
  const canCrowdsManage = hasPermission('crowds.manage');
  const canAttendance = hasPermission('attendance.scan');
  /** معرفات التبويبات + الملف الشخصي (يُعرض أسفل القائمة مع روابط الرئيسية) */
  const sidebarTabIds = useMemo(() => {
    const ids = [...tabs.filter((t) => !t.isSidebarLink).map((t) => t.id), 'profile'];
    let profileIdx = ids.indexOf('profile');
    const insertBeforeProfile = (id) => {
      if (profileIdx >= 0) ids.splice(profileIdx, 0, id);
      else ids.push(id);
      if (profileIdx >= 0) profileIdx += 1;
    };
    if (canAttendance) insertBeforeProfile('attendance');
    if (canCrowdsManage) insertBeforeProfile('survey');
    return ids;
  }, [tabs, canCrowdsManage, canAttendance]);
  const seesOnlyAssignedBookings =
    (hasPermission('bookings.view') || hasPermission('bookings.viewAssigned')) &&
    !hasPermission('users.view') &&
    !hasPermission('bookings.edit');
  /** تم الانتهاء — أي من لديه الصلاحية (يشمل السوبر أدمن والمدير) */
  const canSubmitBookingForReview = hasPermission('bookings.completeAssigned');
  /** مشرف/مدير/سوبر أدمن: مراجعة إتمام الموظف (اعتماد أو إرجاع) */
  const canReviewBookingCompletion = hasPermission('bookings.reviewCompletion');
  const canBookResources = hasPermission('resources.book');
  /** POST /admin/comments يتطلب tasks.add في الباكند (routes/api.php) */
  const canPostAdminTaskComment = hasPermission('tasks.add');
  /** موظف بـ resources.notes دون tasks.add: مسار /employee/tasks/{id}/comments (الباكند يقيّد المهمة المعيّنة) */
  const canPostEmployeeTaskComment =
    hasPermission('resources.notes') && !canPostAdminTaskComment;
  const canUsePrivateCommentBox = canPostAdminTaskComment || canPostEmployeeTaskComment;
  /** رفع مرفقات مع الملاحظة: tasks.add أو attachments.upload (يتوافق مع الباكند) */
  const canAttachFilesToPrivateComment =
    hasPermission('tasks.add') || hasPermission('attachments.upload');
  /** استبدال مرفق موجود (مصوّر يرفع → محرر يعدّل ويعيد رفع نفس المرفق) */
  const canReplaceCommentAttachments = hasPermission('attachments.edit');
  const canAckResourceHandover = hasPermission('resources.acknowledgment');
  const canResolveSupportAsAdmin = hasPermission('support.resolveRequest') || hasPermission('support.cancelRequest');
  /** يظهر مسار المشرف في الدعم: الدور أو أي صلاحية من مسار الإرسال/الإشعار (أحياناً السيرفر لا يعيد notifyEmployee) */
  const canSupervisorHandleSupport =
    role === 'supervisor' ||
    hasPermission('support.notifyEmployee') ||
    hasPermission('support.escalateToAdmin') ||
    hasPermission('support.handleSupervisorRequests');
  /** إبلاغ الموظف وإغلاق الطلب: ليس من دور المدير (admin) — المشرف أو من لديه إشعار موظف بدون دور مدير */
  const canDeliverSupportToEmployee =
    role === 'supervisor' ||
    hasPermission('support.handleSupervisorRequests') ||
    (hasPermission('support.notifyEmployee') && role !== 'admin');
  const [activeTab, setActiveTab] = useState('projects');
  const [seoSubmenuOpen, setSeoSubmenuOpen] = useState(false);
  const [searchParams] = useSearchParams();
  const [selectedBookingId, setSelectedBookingId] = useState(null);
  const [taskForm, setTaskForm] = useState(null);
  const [crowdsBookingId, setCrowdsBookingId] = useState(null);
  /** توفر الموظف حسب التقويم (date_ranges) — مفتاح = id الموظف، false = غير متاح */
  const [taskCalendarAvail, setTaskCalendarAvail] = useState({});
  const [bookingForm, setBookingForm] = useState(null);
  const [bookingSaveLoading, setBookingSaveLoading] = useState(false);
  const bookingSaveInFlight = useRef(false);
  const [taskSaveLoading, setTaskSaveLoading] = useState(false);
  const taskSaveInFlight = useRef(false);
  // خدمات نموذج الحجز (مستقلة عن خدمات الرئيسية) — القائمة من AppDataContext
  const [bookingServiceForm, setBookingServiceForm] = useState(null); // { id, title, is_active }
  const [bookingServicesLoading, setBookingServicesLoading] = useState(false);
  const [serviceForm, setServiceForm] = useState(null);
  const [articleForm, setArticleForm] = useState(null);
  const [departmentForm, setDepartmentForm] = useState(null);
  const [productForm, setProductForm] = useState(null);
  const [selectedProductId, setSelectedProductId] = useState(null);
  const [userForm, setUserForm] = useState(null);
  const [userFormEmailError, setUserFormEmailError] = useState('');
  const [showEmployeePassword, setShowEmployeePassword] = useState(false);
  const [roleForm, setRoleForm] = useState(null);
  const allPermsTrue = React.useMemo(
    () => Object.fromEntries(Object.keys(ALL_PERMISSIONS).map((k) => [k, true])),
    []
  );
  const [rolePermissionsMsg, setRolePermissionsMsg] = useState('');
  const [permissionsPanel, setPermissionsPanel] = useState(null);
  const [profileForm, setProfileForm] = useState(null);
  const [profileMsg, setProfileMsg] = useState('');
  const [pwForm, setPwForm] = useState({ current: '', next: '', confirm: '' });
  const [pwMsg, setPwMsg] = useState('');
  const [pwRecoveryMode, setPwRecoveryMode] = useState(false);
  const [pwRecoveryStep, setPwRecoveryStep] = useState('email');
  const [pwRecoveryEmail, setPwRecoveryEmail] = useState('');
  const [pwRecoveryCode, setPwRecoveryCode] = useState(['', '', '', '']);
  const [pwRecoveryToken, setPwRecoveryToken] = useState('');
  const [pwRecoveryNew, setPwRecoveryNew] = useState('');
  const [pwRecoveryConfirm, setPwRecoveryConfirm] = useState('');
  const [pwRecoveryLoading, setPwRecoveryLoading] = useState(false);
  const [pwRecoveryTimer, setPwRecoveryTimer] = useState(0);
  const [pwRecoveryExpiresAt, setPwRecoveryExpiresAt] = useState(0);
  const pwRecoveryCodeRefs = [useRef(), useRef(), useRef(), useRef()];
  const [privateComment, setPrivateComment] = useState('');
  const [privateCommentFiles, setPrivateCommentFiles] = useState([]);
  const privateCommentFileRef = useRef(null);
  const replaceAttachmentFileRef = useRef(null);
  const pendingReplaceAttachmentRef = useRef(null);
  const [productBookingForm, setProductBookingForm] = useState(null); // { productId, quantity, startDate, startTime, endDate, endTime }
  const [taskDetailAcknowledged, setTaskDetailAcknowledged] = useState(false);
  const [requestForm, setRequestForm] = useState(null); // { type: 'missing_product'|'product_booked', productId: '' }
  const [supportNotifyTexts, setSupportNotifyTexts] = useState({});
  const [supportForwardLoadingId, setSupportForwardLoadingId] = useState(null);
  const [bookingCompletionLoadingId, setBookingCompletionLoadingId] = useState(null);
  const [completionPledgeBookingId, setCompletionPledgeBookingId] = useState(null);
  const [completionPledgeAccepted, setCompletionPledgeAccepted] = useState(false);
  const [approvalPledgeBookingId, setApprovalPledgeBookingId] = useState(null);
  const [approvalPledgeAccepted, setApprovalPledgeAccepted] = useState(false);
  const [approvalSuccessBookingId, setApprovalSuccessBookingId] = useState(null);
  const [replaceAttachmentLoadingKey, setReplaceAttachmentLoadingKey] = useState(null);
  const [superAdminResolutionTexts, setSuperAdminResolutionTexts] = useState({});
  const [taskEmployeeSearch, setTaskEmployeeSearch] = useState('');
  const [taskEmployeeDropdownOpen, setTaskEmployeeDropdownOpen] = useState(false);
  /** تنبيه فوري عند النقر على صف موظف غير متاح (محظور الاختيار) */
  const [taskEmployeeClickHint, setTaskEmployeeClickHint] = useState(null);
  const [notificationsFeed, setNotificationsFeed] = useState({
    items: [],
    loading: false,
    page: 1,
    lastPage: 1,
    error: null,
  });
  const [openedNotificationId, setOpenedNotificationId] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  /** عدد إشعارات النشاط بعد آخر فتح لقائمة الإشعارات (من السيرفر) */
  const [notificationsUnread, setNotificationsUnread] = useState(0);
  const [projectSearchQuery, setProjectSearchQuery] = useState('');
  const [googleCalendarConnected, setGoogleCalendarConnected] = useState(false);
  const [dateFixMsg, setDateFixMsg] = useState('');
  const dateFixMsgTimerRef = useRef(null);
  const bookingDetailsRef = useRef(null);
  const serviceFileRef = useRef(null);
  const articleFileRef = useRef(null);
  const virtualEventFileRef = useRef(null);
  const productFileRef = useRef(null);
  const stockQtyDatalistId = useId().replace(/:/g, '_');

  /** تبديل تبويب الشريط الجانبي — يحدّث الحالة والرابط معاً لتفادي تعارض ?tab= مع activeTab */
  const closeMobileSidebar = () => setSidebarOpen(false);

  const selectTab = (tabId) => {
    setActiveTab(tabId);
    if (tabId !== 'seo') setSeoSubmenuOpen(false);
    const params = new URLSearchParams(window.location.search);
    params.set('tab', tabId);
    if (tabId !== 'seo') params.delete('interface');
    if (tabId !== 'survey' && tabId !== 'attendance') params.delete('booking_id');
    navigate(`/admin?${params.toString()}`, { replace: true });
    closeMobileSidebar();
  };

  const selectSurveyBooking = (bookingId) => {
    setActiveTab('survey');
    const params = new URLSearchParams(window.location.search);
    params.set('tab', 'survey');
    if (bookingId) params.set('booking_id', String(bookingId));
    else params.delete('booking_id');
    navigate(`/admin?${params.toString()}`, { replace: true });
    closeMobileSidebar();
  };

  const selectAttendanceBooking = (bookingId) => {
    setActiveTab('attendance');
    const params = new URLSearchParams(window.location.search);
    params.set('tab', 'attendance');
    if (bookingId) params.set('booking_id', String(bookingId));
    else params.delete('booking_id');
    navigate(`/admin?${params.toString()}`, { replace: true });
    closeMobileSidebar();
  };

  const openSeoHub = () => {
    if (activeTab === 'seo' && seoSubmenuOpen) {
      setSeoSubmenuOpen(false);
      return;
    }
    setSeoSubmenuOpen(true);
    setActiveTab('seo');
    navigate('/admin?tab=seo', { replace: true });
    closeMobileSidebar();
  };

  const openSeoInterface = (key) => {
    setSeoSubmenuOpen(true);
    setActiveTab('seo');
    navigate(`/admin?tab=seo&interface=${encodeURIComponent(key)}`, { replace: true });
    closeMobileSidebar();
  };

  const systemInterfaces = useMemo(
    () => visibleSystemInterfaces(hasPermission),
    [hasPermission],
  );

  const canUseSystemInterfaces =
    hasPermission('seo.view') || hasPermission('blog.view') || hasPermission('services.view');

  const activeSeoInterface = searchParams.get('interface');

  const backToSystemInterfacesHub = () => {
    setSeoSubmenuOpen(true);
    navigate('/admin?tab=seo', { replace: true });
  };

  // إذا كان التبويب الحالي غير موجود في القائمة (مثلاً إلغاء صلاحية المشاريع)، انتقل لأول تبويب — قبل الرسم لتفادي وميض محتوى غير مسموح
  useLayoutEffect(() => {
    if (sidebarTabIds.length && !sidebarTabIds.includes(activeTab)) {
      selectTab(sidebarTabIds[0]);
    }
  }, [sidebarTabIds, activeTab]);

  const flashDateFixMsg = (msg) => {
    if (!msg) return;
    setDateFixMsg(msg);
    if (dateFixMsgTimerRef.current) clearTimeout(dateFixMsgTimerRef.current);
    dateFixMsgTimerRef.current = setTimeout(() => setDateFixMsg(''), 2200);
  };

  // فتح Google Calendar عبر /admin?tab=projects&view=calendar
  useEffect(() => {
    const tabFromUrl = searchParams.get('tab');
    const viewFromUrl = searchParams.get('view');
    if (tabFromUrl === 'blog' && hasPermission('blog.view')) {
      navigate('/admin?tab=seo&interface=blog', { replace: true });
      return;
    }
    if (tabFromUrl === 'services' && hasPermission('services.view')) {
      navigate('/admin?tab=seo&interface=services', { replace: true });
      return;
    }
    if (tabFromUrl && sidebarTabIds.includes(tabFromUrl)) {
      setActiveTab(tabFromUrl);
      if (tabFromUrl === 'seo') setSeoSubmenuOpen(true);
    }
    if (viewFromUrl === 'calendar') {
      window.open(GOOGLE_CALENDAR_URL, '_blank', 'noopener,noreferrer');
      navigate('/admin?tab=projects', { replace: true });
    }
  }, [searchParams, sidebarTabIds, navigate]);

  useEffect(() => {
    if (!sidebarOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setSidebarOpen(false);
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [sidebarOpen]);

  const openGoogleCalendar = () => {
    if (!googleCalendarConnected) {
      selectTab('profile');
      return;
    }
    window.open(GOOGLE_CALENDAR_URL, '_blank', 'noopener,noreferrer');
  };

  // رسالة بعد ربط Google من صفحة callback
  useEffect(() => {
    const google = searchParams.get('google');
    if (google === 'connected') {
      selectTab('profile');
      setGoogleCalendarConnected(true);
    }
  }, [searchParams]);

  // تحديث الصلاحيات من الأدوار المخزّنة + جلب البيانات من API (لمن لديه صلاحية عرض الحجوزات)
  useEffect(() => {
    refreshPermissions();
    // انتظر حتى تكون بيانات المستخدم جاهزة (تجنب تشغيلها قبل تحميل الجلسة)
    // ثم اجلب الداتا. refreshFromAPI داخله يتحقق من الصلاحيات لكل endpoint.
    if (refreshFromAPI && user) {
      refreshFromAPI();
    }
    if (refreshBookingServicesFromAPI && user && hasPermission('booking_services.view')) {
      void refreshBookingServicesFromAPI();
    }
  }, [user?.id]);

  // عند تحديث أدوار السياق: ندمج مع صلاحيات الجلسة من السيرفر — لا نستبدلها بقائمة ناقصة من كائن الدور (تسبب اختفاء مفاتيح مثل attachments.upload).
  useEffect(() => {
    if (!user || !roles?.length) return;
    const roleObj = roles.find(
      (r) => r.name === user.role || String(r.id) === String(user.role) || r.id === user.role
    );
    if (!roleObj?.permissions || typeof roleObj.permissions !== 'object') return;
    const server = user.permissions && typeof user.permissions === 'object' ? user.permissions : {};
    const merged = {};
    for (const key of Object.keys(ALL_PERMISSIONS)) {
      if (Object.prototype.hasOwnProperty.call(server, key)) {
        merged[key] = server[key] === true;
      } else {
        merged[key] = roleObj.permissions[key] === true;
      }
    }
    updateProfile({ permissions: merged });
  }, [user?.id, user?.role, JSON.stringify((roles || []).map((r) => ({ id: r.id, name: r.name, p: r.permissions })))]);

  // تهيئة نموذج الملف الشخصي من بيانات الجلسة الحالية
  useEffect(() => {
    if (activeTab === 'profile' && user) {
      const fromEmployees = (users || []).find((u) => String(u.id) === String(user.id));
      const base = fromEmployees
        ? normalizeProfileFields({ ...user, ...fromEmployees })
        : normalizeProfileFields(user);
      setProfileForm({
        name: base.name || '',
        mobile: base.mobile || base.phone || '',
        email: base.email || '',
      });
      setProfileMsg('');
      setPwForm({ current: '', next: '', confirm: '' });
      setPwMsg('');
    }
  }, [activeTab, user, users]);

  const seesAllSystemNotifications =
    Boolean(user?.is_admin) || user?.role === 'super_admin' || user?.role === 'admin';

  const handleNotificationOpen = async (n) => {
    // فتح/إغلاق التفاصيل بالضغط على البطاقة
    setOpenedNotificationId((prev) => (String(prev) === String(n.id) ? null : n.id));

    // أول فتح لإشعار غير مقروء: علّمه كمقروء
    if (!getToken() || n.is_read) return;
    try {
      // تفعيـل فوري بالواجهة (بدون انتظار الشبكة)
      setNotificationsFeed((s) => ({
        ...s,
        items: s.items.map((x) =>
          x.id === n.id ? { ...x, is_read: true, read_at: new Date().toISOString() } : x
        ),
      }));
      setNotificationsUnread((c) => Math.max(0, c - 1));

      await adminApi.markNotificationRead(n.id);
    } catch (_) {
      /* ignore */
    }
  };

  const handleNotificationHide = async (n, e) => {
    e?.stopPropagation?.();
    if (!getToken() || !n.is_read) return;
    try {
      await adminApi.hideNotification(n.id);
      setNotificationsFeed((s) => ({
        ...s,
        items: s.items.filter((x) => x.id !== n.id),
      }));
    } catch (_) {
      /* ignore */
    }
  };

  const loadNotificationsPage = async (page = 1) => {
    setNotificationsFeed((s) => ({ ...s, loading: true, error: null }));
    try {
      const res = await adminApi.notifications(page, 30);
      const data = Array.isArray(res?.data) ? res.data : [];
      const lastPage = res?.last_page ?? 1;
      setNotificationsFeed((s) => ({
        items: page === 1 ? data : [...s.items, ...data],
        loading: false,
        page,
        lastPage: lastPage,
        error: null,
      }));
    } catch (err) {
      const msg =
        err?.data?.message ||
        err?.data?.error ||
        (err?.status === 403 ? 'لا صلاحية لعرض الإشعارات أو انتهت الجلسة.' : null) ||
        'تعذّر تحميل الإشعارات. تحقق من الاتصال بالسيرفر ثم أعد المحاولة.';
      setNotificationsFeed((s) => ({ ...s, loading: false, error: msg }));
    }
  };

  useEffect(() => {
    if (activeTab !== 'notifications' || !user) return;
    loadNotificationsPage(1);
  }, [activeTab, user?.id]);

  // شارة «إشعارات جديدة»: جلب العدد عند الدخول وعند عودة التركيز للنافذة
  useEffect(() => {
    if (!user?.id || !getToken()) return;
    let cancelled = false;
    const fetchUnread = () => {
      adminApi
        .notificationsUnreadCount()
        .then((res) => {
          if (!cancelled && typeof res?.count === 'number') {
            setNotificationsUnread(res.count);
          }
        })
        .catch(() => {});
    };
    fetchUnread();
    const onFocus = () => fetchUnread();
    window.addEventListener('focus', onFocus);
    const interval = window.setInterval(fetchUnread, 120000);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', onFocus);
      window.clearInterval(interval);
    };
  }, [user?.id]);

  // عند فتح تبويب الأدوار: جلب أحدث الأدوار من الـ API
  useEffect(() => {
    if (activeTab !== 'roles') return;
    if (!hasPermission('permissions.edit')) return;
    adminApi.roles()
      .then((res) => {
        const list = res?.data ?? (Array.isArray(res) ? res : []);
        if (Array.isArray(list) && list.length > 0) setRoles(() => list);
      })
      .catch((err) => {
        if (silenceClientError(err)) return;
        const msg = err?.data?.message || err?.response?.data?.message;
        if (msg) alert(msg);
      });
  }, [activeTab]);

  const [virtualEventForm, setVirtualEventForm] = useState(null);

  useEffect(() => {
    setTaskDetailAcknowledged(false);
    setRequestForm(null);
    setPrivateComment('');
  }, [selectedBookingId]);

  const bookingMap = (bookings || []).reduce((acc, b) => {
    acc[b.id] = b;
    return acc;
  }, {});

  const taskAvailabilityOptions = useMemo(
    () => ({
      validBookingIds: new Set((bookings || []).map((b) => String(b.id))),
    }),
    [bookings]
  );

  const employees = (users || []).filter((u) => u.role === 'employee');
  const supervisorOptions = useMemo(
    () => (users || []).filter((u) => isSupervisorUser(u, roles)),
    [users, roles]
  );

  // من لديه إضافة/تعديل قسم: جلب المشرفين تلقائياً عند فتح النموذج (بلا اشتراط users.view)
  useEffect(() => {
    if (!departmentForm) return;
    if (!needsDepartmentSupervisorList(hasPermission)) return;
    if (supervisorOptions.length > 0) return;

    let cancelled = false;
    (async () => {
      try {
        let rolesList = roles || [];
        if (!rolesList.length) {
          try {
            const rolesRes = await adminApi.roles();
            const rList = rolesRes?.data ?? (Array.isArray(rolesRes) ? rolesRes : []);
            if (Array.isArray(rList) && rList.length > 0) {
              rolesList = rList;
              if (!cancelled) setRoles(() => rList);
            }
          } catch (_) {}
        }
        const empsRes = await adminApi.employees({ all: true });
        const eList = empsRes?.data || (Array.isArray(empsRes) ? empsRes : []);
        if (!cancelled && Array.isArray(eList) && eList.length > 0) {
          const mapped = eList.map((e) => mapApiEmployeeRecord(e, rolesList));
          const sups = mapped.filter((u) => isSupervisorUser(u, rolesList));
          if (sups.length > 0) {
            setUsers((prev) => {
              const prevIds = new Set((prev || []).map((u) => String(u.id)));
              const merged = [...(prev || [])];
              sups.forEach((s) => {
                if (!prevIds.has(String(s.id))) merged.push(s);
              });
              return merged;
            });
          }
        }
      } catch (_) {}
    })();
    return () => {
      cancelled = true;
    };
  }, [departmentForm, supervisorOptions.length, roles, hasPermission, setRoles, setUsers]);

  const getEmployeesByDepartment = (deptId) =>
    !deptId ? [] : employees.filter((e) => e.departmentId === deptId);

  // قائمة المشاريع: للموظف يُفلترها الباكند (حجوزات فيها مهمة له). للمدير/المشرف كل الحجوزات.
  const visibleBookings = bookings || [];
  const selectedBooking = selectedBookingId ? (bookings || []).find((b) => b.id == selectedBookingId) : null;
  const linkedTask = selectedBookingId
    ? (tasks || []).find((t) => String(t.bookingId) === String(selectedBookingId))
    : null;
  const taskDetailComments = linkedTask ? (taskComments || []).filter((c) => c.taskId === linkedTask.id && c.isPrivate) : [];

  // عند اختيار مشروع من الجدول: انقل العرض مباشرة لتفاصيله (بدون سكرول يدوي)
  useEffect(() => {
    if (!selectedBookingId) return;
    const el = bookingDetailsRef.current;
    if (!el) return;
    try {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch {
      // بعض البيئات قد لا تدعم smooth
      el.scrollIntoView();
    }
  }, [selectedBookingId]);
  const taskDetailSupportRequests = linkedTask ? (supportRequests || []).filter((r) => r.taskId === linkedTask.id) : [];
  /** عمود «آخر تحديث» + التعليقات جنباً إلى جنب؛ إن لم يُعرض اللوح نُبقي السطر في بطاقة المشروع */
  const showProjectCommentsLogPanel =
    Boolean(linkedTask) &&
    (taskDetailComments.length > 0 || canUsePrivateCommentBox || hasPermission('tasks.edit'));
  /** إظهار لوحة إتمام المشروع ومراجعته */
  const showBookingCompletionPanel =
    Boolean(selectedBooking) &&
    (canSubmitBookingForReview ||
      canReviewBookingCompletion ||
      hasPermission('bookings.changeStatus') ||
      selectedBooking?.employeeCompletedAt);

  const handleLogout = () => {
    logout();
    navigate('/admin/login', { replace: true });
  };

  // --- Tasks: مرتبطة بالحجز (task.bookingId). إضافة/تعديل من داخل تفاصيل الحجز.

  const addTask = (forBookingId = null) => {
    const booking = forBookingId != null ? (bookingMap[forBookingId] ?? (bookings || []).find((b) => b.id == forBookingId)) : null;
    setTaskForm({
      id: null,
      name: '',
      description: '',
      departmentId: '',
      departmentIds: [],
      assignedEmployeeId: '',
      assignedEmployeeIds: [],
      startDate: booking?.dateFrom || booking?.date?.split?.(' ')?.[0] || '',
      endDate: booking?.dateTo || booking?.date?.split?.(' ')?.[0] || '',
      time: booking?.time || '',
      timeEnd: '',
      employeeSchedules: {},
      status: TASK_STATUS.PENDING,
      bookingId: forBookingId || null,
      projectId: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  };
  const editTask = (t) => {
    const booking = t.bookingId != null ? (bookingMap[t.bookingId] ?? (bookings || []).find((b) => b.id == t.bookingId)) : null;
    const fromBooking = booking
      ? {
          startDate: booking.dateFrom || t.startDate || '',
          endDate: booking.dateTo || t.endDate || '',
          time: booking.time || t.time || '',
        }
      : {};
    const assignedEmployeeIds = Array.isArray(t.assignedEmployeeIds)
      ? t.assignedEmployeeIds
      : (t.assignedEmployeeId ? [String(t.assignedEmployeeId)] : []);
    let employeeSchedules =
      t.employeeSchedules && typeof t.employeeSchedules === 'object' && !Array.isArray(t.employeeSchedules)
        ? { ...t.employeeSchedules }
        : {};
    for (const id of assignedEmployeeIds) {
      const sid = String(id);
      if (!employeeSchedules[sid]) {
        employeeSchedules[sid] = {
          startDate: t.startDate || fromBooking.startDate || '',
          endDate: t.endDate || fromBooking.endDate || '',
          time: t.time || fromBooking.time || '',
          timeEnd: t.timeEnd || '',
        };
      }
    }
    setTaskForm({
      ...t,
      departmentIds: Array.isArray(t.departmentIds) ? t.departmentIds : (t.departmentId ? [String(t.departmentId)] : []),
      assignedEmployeeIds,
      employeeSchedules,
      ...fromBooking,
      updatedAt: new Date().toISOString(),
    });
  };
  const cancelTaskForm = () => setTaskForm(null);

  const taskEmployeeConflictInfo = useMemo(() => {
    if (!taskForm) return { selectedConflicts: [] };
    const excludeId = taskForm.id && /^\d+$/.test(String(taskForm.id)) ? taskForm.id : null;
    const ids = Array.isArray(taskForm.assignedEmployeeIds) ? taskForm.assignedEmployeeIds : [];
    const proposedByEmp = {};
    for (const id of ids) {
      proposedByEmp[String(id)] = proposedForEmployeeFromTaskForm(taskForm, id);
    }
    const selectedConflicts = [];
    for (const id of ids) {
      const r = isEmployeeAvailableForWindow(String(id), proposedByEmp[String(id)], tasks, excludeId, taskAvailabilityOptions);
      const calBusy = taskCalendarAvail[String(id)] === false;
      if (!r.ok || calBusy) {
        const u = (users || []).find((x) => String(x.id) === String(id));
        const parts = [];
        if (!r.ok) parts.push(r.message || 'تعارض مع مهمة أخرى');
        if (calBusy) parts.push('غير متاح حسب التقويم (حجز في نفس الفترة)');
        selectedConflicts.push({
          id: String(id),
          name: u?.name || u?.email || id,
          message: parts.join(' — '),
        });
      }
    }
    return { selectedConflicts };
  }, [taskForm, tasks, users, taskAvailabilityOptions, taskCalendarAvail]);

  useEffect(() => {
    if (!taskForm) {
      setTaskCalendarAvail({});
      return;
    }
    const ids = Array.isArray(taskForm.assignedEmployeeIds)
      ? taskForm.assignedEmployeeIds.filter((x) => /^\d+$/.test(String(x)))
      : [];
    if (ids.length === 0) {
      setTaskCalendarAvail({});
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      const next = {};
      for (const id of ids) {
        const p = proposedForEmployeeFromTaskForm(taskForm, id);
        const df = toDateOnly(p.startDate);
        const dt = toDateOnly(p.endDate || p.startDate);
        if (!df || !dt) {
          next[String(id)] = null;
          continue;
        }
        try {
          const res = await adminApi.checkEmployeeAvailability({
            employee_id: Number(id),
            date_from: df,
            date_to: dt,
          });
          next[String(id)] = res?.is_available === false ? false : res?.is_available === true ? true : null;
        } catch {
          next[String(id)] = null;
        }
      }
      if (!cancelled) setTaskCalendarAvail(next);
    }, 450);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    taskForm?.assignedEmployeeIds?.join(','),
    taskForm?.startDate,
    taskForm?.endDate,
    taskForm?.time,
    taskForm?.timeEnd,
    taskForm?.employeeSchedules && JSON.stringify(taskForm.employeeSchedules),
    taskForm?.id,
  ]);

  useEffect(() => {
    setTaskEmployeeClickHint(null);
  }, [
    taskForm?.startDate,
    taskForm?.endDate,
    taskForm?.time,
    taskForm?.timeEnd,
    taskForm?.assignedEmployeeIds?.join(','),
    taskForm?.employeeSchedules && JSON.stringify(taskForm.employeeSchedules),
    taskForm?.id,
  ]);

  /** تغيير حالة المهمة → توحيد حالة المشروع في الجدول (نفس القيم في الواجهة) */
  const syncBookingStatusFromTask = async (bookingIdStr, taskStatusUi) => {
    if (!bookingIdStr || !/^\d+$/.test(String(bookingIdStr))) return;
    if (!hasPermission('bookings.edit') && !hasPermission('bookings.changeStatus')) return;
    try {
      await adminApi.updateBooking(bookingIdStr, { status: bookingStatusToApi(taskStatusUi) });
      setBookings((prev) =>
        (prev || []).map((b) =>
          String(b.id) === String(bookingIdStr) ? { ...b, status: taskStatusUi } : b
        )
      );
    } catch (_) {}
  };

  /** تحديث حالة المهام محلياً دون انتظار API (بعد إتمام/مراجعة المشروع) */
  const patchTasksForBooking = (bookingIdStr, taskStatus) => {
    if (!bookingIdStr) return;
    setTasks((prev) =>
      (prev || []).map((tt) =>
        String(tt.bookingId) === String(bookingIdStr)
          ? { ...tt, status: taskStatus, updatedAt: new Date().toISOString() }
          : tt
      )
    );
  };

  /** إرجاع حجوزات المنتجات للمخزون محلياً بعد اعتماد المشروع */
  const releaseProductsForBooking = (bookingIdStr) => {
    const taskIds = new Set(
      (tasks || [])
        .filter((t) => String(t.bookingId) === String(bookingIdStr))
        .map((t) => String(t.id))
    );
    if (taskIds.size === 0) return;
    setProductSelections((prev) =>
      (prev || []).map((s) =>
        taskIds.has(String(s.taskId)) ? { ...s, status: 'returned' } : s
      )
    );
  };

  /** تغيير حالة المشروع → مواءمة كل المهام المرتبطة بنفس الحالة */
  const syncTasksStatusFromBooking = async (bookingIdStr, bookingUiStatus) => {
    if (!bookingIdStr) return;
    const related = (tasks || []).filter((t) => String(t.bookingId) === String(bookingIdStr));
    if (related.length === 0) return;
    if (!hasPermission('tasks.edit') && !hasPermission('tasks.changeStatus')) return;
    for (const t of related) {
      if (!/^\d+$/.test(String(t.id))) continue;
      try {
        await adminApi.updateTask(t.id, { status: bookingUiStatus });
      } catch (_) {}
    }
    setTasks((prev) =>
      (prev || []).map((tt) =>
        String(tt.bookingId) === String(bookingIdStr)
          ? { ...tt, status: bookingUiStatus, updatedAt: new Date().toISOString() }
          : tt
      )
    );
  };

  const saveTask = async () => {
    if (taskSaveInFlight.current || taskSaveLoading) return;
    if (!taskForm?.name?.trim()) {
      alert('الرجاء وضع أو اختيار اسم للمهمة');
      return;
    }
    const employeeIdsRaw = Array.isArray(taskForm.assignedEmployeeIds) ? taskForm.assignedEmployeeIds : [];
    const employeeIds = employeeIdsRaw.filter((x) => /^\d+$/.test(String(x)));
    const primaryEmployeeIdFallback =
      taskForm.assignedEmployeeId && /^\d+$/.test(String(taskForm.assignedEmployeeId))
        ? String(taskForm.assignedEmployeeId)
        : null;
    if (employeeIds.length === 0 && !primaryEmployeeIdFallback) {
      alert('لا يمكن حفظ مهمة بدون موظف. اختر موظفاً واحداً على الأقل ثم احفظ.');
      return;
    }
    const empLabel = (uid) => (users || []).find((u) => String(u.id) === String(uid))?.name || `#${uid}`;
    const requireScheduleForEmployee = (uid) => {
      const u = (users || []).find((x) => String(x.id) === String(uid));
      // كل الأدوار تتطلب نافذة (من/إلى) مثل الموظف، والاستثناء الوحيد: super_admin
      const r = String(u?.role || '').toLowerCase();
      return r !== 'super_admin';
    };
    const schedCheck = validateTaskDateTimeRequired(taskForm, empLabel, requireScheduleForEmployee);
    if (!schedCheck.ok) {
      alert(schedCheck.message);
      return;
    }
    taskSaveInFlight.current = true;
    setTaskSaveLoading(true);
    try {
    const primaryEmployeeId =
      employeeIds.length > 0
        ? Number(employeeIds[0])
        : (taskForm.assignedEmployeeId && /^\d+$/.test(String(taskForm.assignedEmployeeId)) ? Number(taskForm.assignedEmployeeId) : null);
    const proposedByEmp = {};
    for (const id of employeeIds) {
      proposedByEmp[String(id)] = proposedForEmployeeFromTaskForm(taskForm, id);
    }
    for (const id of employeeIds) {
      const p = proposedByEmp[String(id)];
      const df = toDateOnly(p.startDate);
      const dt = toDateOnly(p.endDate || p.startDate);
      try {
        const res = await adminApi.checkEmployeeAvailability({
          employee_id: Number(id),
          date_from: df,
          date_to: dt,
        });
        if (res?.is_available === false) {
          alert(
            `الموظف ${empLabel(id)} غير متاح في هذه الفترة (يوجد حجز على التقويم يتقاطع مع التواريخ).`
          );
          return;
        }
      } catch {
        alert('تعذّر التحقق من توفر الموظف على السيرفر. تحقق من الاتصال ثم أعد المحاولة.');
        return;
      }
    }
    const excludeId = taskForm.id && /^\d+$/.test(String(taskForm.id)) ? taskForm.id : null;
    const preCheck = validateEmployeesForProposedTask(employeeIds, proposedByEmp, tasks, excludeId, taskAvailabilityOptions);
    if (!preCheck.ok) {
      setTaskEmployeeClickHint(preCheck.message || 'موظف غير متاح في هذه الفترة.');
      return;
    }
    const schedEmployeeIds = employeeIds.filter((id) => requireScheduleForEmployee(id));
    const firstWin = schedEmployeeIds.length
      ? proposedForEmployeeFromTaskForm(taskForm, schedEmployeeIds[0])
      : (employeeIds.length ? proposedForEmployeeFromTaskForm(taskForm, employeeIds[0]) : null);
    const apiPayload = {
      name: taskForm.name.trim(),
      description: taskForm.description?.trim() || null,
      status: taskForm.status || 'pending',
      booking_id: taskForm.bookingId && /^\d+$/.test(String(taskForm.bookingId)) ? Number(taskForm.bookingId) : null,
      project_id: !taskForm.bookingId && taskForm.projectId && /^\d+$/.test(String(taskForm.projectId)) ? Number(taskForm.projectId) : null,
      employee_id: primaryEmployeeId,
      employee_ids: employeeIds.map((x) => Number(x)),
      start_date: firstWin?.startDate || taskForm.startDate || null,
      end_date: firstWin?.endDate || firstWin?.startDate || taskForm.endDate || null,
      time: (firstWin?.time || taskForm.time)?.trim() || null,
      time_end: (firstWin?.timeEnd || taskForm.timeEnd)?.trim() || null,
    };
    if (schedEmployeeIds.length > 0) {
      apiPayload.employee_schedules = schedEmployeeIds.map((id) => {
        const p = proposedForEmployeeFromTaskForm(taskForm, id);
        return {
          employee_id: Number(id),
          start_date: p.startDate || null,
          end_date: p.endDate || p.startDate || null,
          time: p.time?.trim() || null,
          time_end: p.timeEnd?.trim() || null,
        };
      });
    }
    const isDbId = taskForm.id && /^\d+$/.test(String(taskForm.id));
    const nameOf = (uid) => (users || []).find((u) => String(u.id) === String(uid))?.name || uid;
      if (isDbId) {
        const prevT = (tasks || []).find((x) => String(x.id) === String(taskForm.id));
        const updated = await adminApi.updateTask(taskForm.id, apiPayload);
        const mapped = mapApiTask(updated);
        setTasks((prev) => prev.map((x) => (x.id === taskForm.id ? mapped : x)));
        const bid = mapped.bookingId ? String(mapped.bookingId) : null;
        if (bid && prevT) {
          const diffs = buildTaskFieldDiffs(prevT, mapped, nameOf);
          if (diffs.length) {
            setProjectActivityLogById((p) =>
              pushActivityEntry(p, bid, {
                at: new Date().toISOString(),
                byName: user?.name || '—',
                changes: diffs,
              })
            );
          }
        }
        if (bid && (!prevT || prevT.status !== mapped.status)) {
          await syncBookingStatusFromTask(bid, mapped.status);
        }
      } else {
        const created = await adminApi.createTask(apiPayload);
        const mapped = mapApiTask(created);
        setTasks((prev) => [...prev, mapped]);
        const bid = mapped.bookingId ? String(mapped.bookingId) : null;
        if (bid) {
          setProjectActivityLogById((p) =>
            pushActivityEntry(p, bid, {
              at: new Date().toISOString(),
              byName: user?.name || '—',
              changes: [
                {
                  field: 'المهمة',
                  fromLabel: '—',
                  toLabel: `إضافة: ${displayBookingField(mapped.name)}`,
                },
              ],
            })
          );
        }
        if (bid) {
          await syncBookingStatusFromTask(bid, mapped.status);
        }
      }
      setTaskForm(null);
    } catch (err) {
      alertFromResponse(err, 'فشل حفظ المهمة');
    } finally {
      taskSaveInFlight.current = false;
      setTaskSaveLoading(false);
    }
  };
  const updateTaskStatus = async (taskId, status) => {
    const prevTask = (tasks || []).find((t) => String(t.id) === String(taskId));
    const bid = prevTask?.bookingId != null ? String(prevTask.bookingId) : null;
    if (/^\d+$/.test(String(taskId))) {
      try {
        await adminApi.updateTask(taskId, { status });
      } catch (_) {}
    }
    setTasks((prev) =>
      prev.map((t) =>
        t.id === taskId ? { ...t, status, updatedAt: new Date().toISOString() } : t
      )
    );
    if (bid && prevTask && prevTask.status !== status) {
      setProjectActivityLogById((p) =>
        pushActivityEntry(p, bid, {
          at: new Date().toISOString(),
          byName: user?.name || '—',
          changes: [
            {
              field: 'حالة المهمة',
              fromLabel: TASK_STATUS_LABELS[prevTask.status] || displayBookingField(prevTask.status),
              toLabel: TASK_STATUS_LABELS[status] || displayBookingField(status),
            },
          ],
        })
      );
    }
    if (bid) {
      await syncBookingStatusFromTask(bid, status);
    }
  };
  const deleteTask = async (id) => {
    if (!window.confirm('هل أنت متأكد من حذف هذه المهمة؟')) return;
    const taskToDelete = (tasks || []).find((t) => t.id === id);
    if (/^\d+$/.test(String(id))) {
      try {
        await adminApi.deleteTask(id);
      } catch (err) {
        alertApiError(err, 'فشل حذف المهمة');
        return;
      }
    }
    const delBid = taskToDelete?.bookingId != null ? String(taskToDelete.bookingId) : null;
    if (delBid) {
      setProjectActivityLogById((p) =>
        pushActivityEntry(p, delBid, {
          at: new Date().toISOString(),
          byName: user?.name || '—',
          changes: [
            {
              field: 'المهمة',
              fromLabel: displayBookingField(taskToDelete?.name) || '—',
              toLabel: 'تم الحذف',
            },
          ],
        })
      );
    }
    setTasks((prev) => prev.filter((t) => t.id !== id));
    setProductSelections((prev) => prev.filter((p) => p.taskId !== id));
    setTaskComments((prev) => prev.filter((c) => c.taskId !== id));
    setSupportRequests((prev) => prev.filter((r) => r.taskId !== id));
    if (taskToDelete?.bookingId === selectedBookingId) setSelectedBookingId(null);
    setTaskForm((f) => (f?.id === id ? null : f));
  };

  // Product selection: متوفر إذا بقي في المخزون بعد جمع كل الحجوزات المتداخلة مع تواريخ المهمة (مثل الباكند)
  const getProductLiveStatus = (productId, task) => {
    if (!task?.startDate) return 'unavailable';
    const start = task.startDate;
    const end = task.endDate || task.startDate;

    const prod = (resources || []).find((p) => String(p.id) === String(productId));
    const totalQty = Math.max(1, parseInt(String(prod?.quantity ?? 1), 10) || 1);

    const overlapping = (productSelections || []).filter((s) => {
      if (String(s.status || 'reserved') === 'returned') return false;
      if (String(s.productId) !== String(productId)) return false;
      const sStart = s.startDate || '';
      const sEnd = s.endDate || s.startDate || '';
      if (!sStart || !sEnd) return false;
      return sStart <= end && sEnd >= start;
    });

    const reservedSum = overlapping.reduce(
      (acc, s) => acc + Math.max(1, parseInt(String(s.quantity ?? 1), 10) || 1),
      0
    );

    const selectedForThis = overlapping.some((s) => String(s.taskId) === String(task.id));
    if (selectedForThis) return 'booked_this_date';

    const available = totalQty - reservedSum;
    if (available > 0) return 'available';
    return 'booked_this_date';
  };

  const openProductBookingForm = (taskId, productId, task) => {
    const status = getProductLiveStatus(productId, task);
    const existing = (productSelections || []).find(
      (s) => s.taskId === taskId && s.productId === productId && String(s.status || 'reserved') !== 'returned'
    );
    if (status === 'booked_this_date' && !existing) return;
    if (existing) {
      setProductSelections((prev) => prev.filter((s) => !(s.taskId === taskId && s.productId === productId)));
      const pbServerId = existing.id && /^\d+$/.test(String(existing.id)) ? Number(existing.id) : null;
      const bid = bookingIdFromTaskId(tasks, taskId);
      const productName =
        (resources || []).find((p) => String(p.id) === String(productId))?.name?.trim() || 'منتج';
      const writeCancelLog = () => {
        if (!bid) return;
        setProjectActivityLogById((p) =>
          pushActivityEntry(p, bid, {
            at: new Date().toISOString(),
            byName: user?.name || '—',
            changes: [
              {
                field: 'حجز الموارد',
                fromLabel: `محجوز: ${productName}`,
                toLabel: 'إلغاء الحجز',
              },
            ],
          })
        );
      };
      if (pbServerId != null) {
        void (async () => {
          try {
            await adminApi.deleteProductBooking(pbServerId);
            writeCancelLog();
          } catch (_) {}
        })();
      } else {
        writeCancelLog();
      }
      return;
    }
    // فتح فورم تفاصيل الحجز
    setProductBookingForm({
      taskId,
      productId,
      quantity: 1,
      startDate: toDateOnly(task.startDate) || '',
      startTime: task.time || '',
      endDate: toDateOnly(task.endDate || task.startDate) || '',
      endTime: '',
    });
  };

  const confirmProductBooking = async () => {
    if (!productBookingForm) return;
    if (hasPermission('resources.acknowledgment') && !taskDetailAcknowledged) {
      alert('يرجى الإقرار أولاً.');
      return;
    }
    const { taskId, productId, quantity, startDate, startTime, endDate, endTime } = productBookingForm;
    const taskIdNum = /^\d+$/.test(String(taskId)) ? Number(taskId) : null;
    const productIdNum = productId && /^\d+$/.test(String(productId)) ? Number(productId) : null;
    if (taskIdNum != null && productIdNum != null) {
      try {
        const qty = Math.max(1, parseInt(String(quantity), 10) || 1);
        const sd = toDateOnly(startDate);
        const ed = toDateOnly(endDate || startDate);
        const payload = { product_id: productIdNum, quantity: qty };
        if (sd) payload.start_date = sd;
        if (ed) payload.end_date = ed;
        const created = await adminApi.bookTaskProduct(taskIdNum, payload);
        setProductSelections((prev) => [
          ...prev.filter((s) => !(s.taskId === taskId && s.productId === productId)),
          {
            id: String(created?.id ?? Date.now()),
            taskId,
            productId,
            quantity: Number(quantity) || 1,
            startDate,
            startTime,
            endDate: endDate || startDate,
            endTime,
            status: 'reserved',
          },
        ]);
        const bid = bookingIdFromTaskId(tasks, taskId);
        const productName =
          (resources || []).find((p) => String(p.id) === String(productId))?.name?.trim() || 'منتج';
        const range =
          sd && ed && ed !== sd ? `${sd} → ${ed}` : sd || '';
        if (bid) {
          setProjectActivityLogById((p) =>
            pushActivityEntry(p, bid, {
              at: new Date().toISOString(),
              byName: user?.name || '—',
              changes: [
                {
                  field: 'حجز الموارد',
                  fromLabel: '—',
                  toLabel: `محجوز: ${productName} — كمية ${qty}${range ? ` — ${range}` : ''}`,
                },
              ],
            })
          );
        }
        setProductBookingForm(null);
        return;
      } catch (err) {
        alertFromResponse(err, 'فشل حجز المنتج للمهمة');
        return;
      }
    }
    setProductSelections((prev) => [
      ...prev.filter((s) => !(s.taskId === taskId && s.productId === productId)),
      {
        id: String(Date.now()),
        taskId,
        productId,
        quantity: Number(quantity) || 1,
        startDate,
        startTime,
        endDate: endDate || startDate,
        endTime,
      },
    ]);
    {
      const bid = bookingIdFromTaskId(tasks, taskId);
      const productName =
        (resources || []).find((p) => String(p.id) === String(productId))?.name?.trim() || 'منتج';
      const sd = toDateOnly(startDate);
      const ed = toDateOnly(endDate || startDate);
      const qty = Math.max(1, parseInt(String(quantity), 10) || 1);
      const range = sd && ed && ed !== sd ? `${sd} → ${ed}` : sd || '';
      if (bid) {
        setProjectActivityLogById((p) =>
          pushActivityEntry(p, bid, {
            at: new Date().toISOString(),
            byName: user?.name || '—',
            changes: [
              {
                field: 'حجز الموارد',
                fromLabel: '—',
                toLabel: `محجوز: ${productName} — كمية ${qty}${range ? ` — ${range}` : ''}`,
              },
            ],
          })
        );
      }
    }
    setProductBookingForm(null);
  };

  const toggleProductSelection = openProductBookingForm;

  const currentTaskIdForComment = linkedTask?.id;

  const savePrivateComment = async () => {
    if (!currentTaskIdForComment || !user?.id) return;
    const bodyTrim = privateComment.trim();
    const files = Array.isArray(privateCommentFiles) ? privateCommentFiles.filter(Boolean) : [];
    if (!bodyTrim && files.length === 0) return;
    if (files.length > 0 && !canAttachFilesToPrivateComment) {
      alert('ليس لديك صلاحية رفع مرفقات الملاحظات');
      return;
    }
    const taskIdNum = /^\d+$/.test(String(currentTaskIdForComment)) ? Number(currentTaskIdForComment) : null;
    if (taskIdNum != null) {
      if (!canUsePrivateCommentBox) return;
      try {
        let created;
        if (canPostEmployeeTaskComment) {
          created =
            files.length > 0
              ? await employeeApi.addTaskComment(taskIdNum, bodyTrim, files)
              : await employeeApi.addTaskComment(taskIdNum, bodyTrim);
        } else if (files.length > 0) {
          created = await adminApi.createCommentWithFiles({
            task_id: taskIdNum,
            body: bodyTrim,
            files,
          });
        } else {
          created = await adminApi.createComment({ body: bodyTrim, task_id: taskIdNum });
        }
        const mapped = mapApiComment(created);
        setTaskComments((prev) => {
          const keep = prev.filter(
            (c) =>
              !(
                String(c.taskId) === String(currentTaskIdForComment) &&
                String(c.userId) === String(user?.id) &&
                c.fromServer === false
              )
          );
          const withoutDupId = keep.filter((c) => String(c.id) !== String(mapped.id));
          return [...withoutDupId, mapped];
        });
        {
          const tForLog = (tasks || []).find((x) => String(x.id) === String(currentTaskIdForComment));
          const bidLog = tForLog?.bookingId != null ? String(tForLog.bookingId) : null;
          const snippet = bodyTrim.replace(/\s+/g, ' ').trim().slice(0, 100);
          const tail = bodyTrim.length > 100 ? '…' : '';
          if (bidLog) {
            setProjectActivityLogById((p) =>
              pushActivityEntry(p, bidLog, {
                at: new Date().toISOString(),
                byName: user?.name || '—',
                changes: [
                  {
                    field: 'تعليق خاص',
                    fromLabel: '—',
                    toLabel: files.length ? `${snippet}${tail} (+ مرفقات)` : `${snippet}${tail}`,
                  },
                ],
              })
            );
          }
        }
        setPrivateComment('');
        setPrivateCommentFiles([]);
        if (privateCommentFileRef.current) privateCommentFileRef.current.value = '';
      } catch (err) {
        alertFromResponse(err, 'فشل حفظ الملاحظة');
      }
      return;
    }
    setTaskComments((prev) => [
      ...prev.filter(
        (c) =>
          !(
            String(c.taskId) === String(currentTaskIdForComment) &&
            String(c.userId) === String(user?.id) &&
            c.fromServer === false
          )
      ),
      {
        id: String(Date.now()),
        taskId: currentTaskIdForComment,
        userId: user.id,
        comment: bodyTrim,
        attachments: [],
        isPrivate: true,
        createdAt: new Date().toISOString(),
        fromServer: false,
      },
    ]);
    {
      const tForLog = (tasks || []).find((x) => String(x.id) === String(currentTaskIdForComment));
      const bidLog = tForLog?.bookingId != null ? String(tForLog.bookingId) : null;
      const snippet = bodyTrim.replace(/\s+/g, ' ').trim().slice(0, 100);
      const tail = bodyTrim.length > 100 ? '…' : '';
      if (bidLog) {
        setProjectActivityLogById((p) =>
          pushActivityEntry(p, bidLog, {
            at: new Date().toISOString(),
            byName: user?.name || '—',
            changes: [
              {
                field: 'تعليق خاص',
                fromLabel: '—',
                toLabel: `${snippet}${tail}`,
              },
            ],
          })
        );
      }
    }
    setPrivateComment('');
    setPrivateCommentFiles([]);
    if (privateCommentFileRef.current) privateCommentFileRef.current.value = '';
  };

  const openReplaceAttachmentPicker = (commentId, attIndex) => {
    if (!canReplaceCommentAttachments || replaceAttachmentLoadingKey) return;
    pendingReplaceAttachmentRef.current = { commentId: String(commentId), attIndex };
    replaceAttachmentFileRef.current?.click();
  };

  const onReplaceAttachmentFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const pending = pendingReplaceAttachmentRef.current;
    pendingReplaceAttachmentRef.current = null;
    if (!file || !pending || !currentTaskIdForComment) return;
    const { commentId, attIndex } = pending;
    const taskIdNum = /^\d+$/.test(String(currentTaskIdForComment)) ? Number(currentTaskIdForComment) : null;
    if (taskIdNum == null || !/^\d+$/.test(String(commentId))) return;
    const loadKey = `${commentId}-${attIndex}`;
    setReplaceAttachmentLoadingKey(loadKey);
    try {
      let raw;
      if (canPostAdminTaskComment) {
        raw = await adminApi.replaceCommentAttachment(Number(commentId), attIndex, file);
      } else if (canPostEmployeeTaskComment) {
        raw = await employeeApi.replaceTaskCommentAttachment(taskIdNum, Number(commentId), attIndex, file);
      } else {
        alert('لا يوجد مسار مسموح لاستبدال المرفق لهذا الحساب.');
        return;
      }
      const mapped = mapApiComment(raw);
      setTaskComments((prev) => prev.map((c) => (c.id === String(commentId) ? mapped : c)));
      {
        const tForLog = (tasks || []).find((x) => String(x.id) === String(currentTaskIdForComment));
        const bidLog = tForLog?.bookingId != null ? String(tForLog.bookingId) : null;
        if (bidLog) {
          setProjectActivityLogById((p) =>
            pushActivityEntry(p, bidLog, {
              at: new Date().toISOString(),
              byName: user?.name || '—',
              changes: [
                {
                  field: 'مرفق تعليق',
                  fromLabel: '—',
                  toLabel: 'تم استبدال الملف',
                },
              ],
            })
          );
        }
      }
    } catch (err) {
      alertFromResponse(err, 'فشل استبدال المرفق');
    } finally {
      setReplaceAttachmentLoadingKey(null);
    }
  };

  const patchSupportInState = (apiJson) => {
    const raw = apiJson?.support_request ?? apiJson;
    if (!raw || raw.id == null) return;
    const mapped = mapApiSupportRequest(raw);
    setSupportRequests((prev) => {
      const idx = prev.findIndex((r) => String(r.id) === String(mapped.id));
      if (idx === -1) return [...prev, mapped];
      const next = [...prev];
      next[idx] = mapped;
      return next;
    });
  };

  const createRequestForSupervisor = async (type, productId, productText) => {
    if (!currentTaskIdForComment) return;
    let productName;
    let resolvedProductId;
    if (type === 'missing_product') {
      if (!productText || !productText.trim()) return;
      productName = productText.trim();
      resolvedProductId = '';
    } else {
      if (!productId) return;
      const product = (resources || []).find((p) => p.id === productId);
      productName = product?.name || productId;
      resolvedProductId = productId;
    }
    const localId = String(Date.now());
    const message = type === 'missing_product'
      ? `المنتج غير موجود في القائمة: ${productName}`
      : `المنتج محجوز في التاريخ المطلوب: ${productName}`;

    setSupportRequests((prev) => [
      ...prev,
      {
        id: localId,
        taskId: String(currentTaskIdForComment),
        type,
        productId: resolvedProductId,
        productName,
        title: '',
        message,
        workflowStatus: 'pending_supervisor',
        status: 'pending',
        eventHeadline: selectedBooking?.subject || selectedBooking?.name || '',
        eventSubtitle: linkedTask?.name || '',
        createdAt: new Date().toISOString(),
      },
    ]);

    const taskIdNum = /^\d+$/.test(String(currentTaskIdForComment)) ? Number(currentTaskIdForComment) : null;
    const productIdNum = resolvedProductId && /^\d+$/.test(String(resolvedProductId)) ? Number(resolvedProductId) : null;
    const title = type === 'missing_product'
      ? `طلب دعم — منتج غير موجود: ${productName}`
      : `طلب دعم — منتج محجوز: ${productName}`;
    const payload = {
      title,
      description: message,
      task_id: taskIdNum ?? undefined,
      request_type: type,
      product_id: productIdNum ?? undefined,
    };
    try {
      let created;
      if (hasPermission('tasks.edit') || role === 'super_admin' || role === 'admin' || role === 'supervisor') {
        const employeeId = linkedTask?.assignedEmployeeId && /^\d+$/.test(String(linkedTask.assignedEmployeeId))
          ? Number(linkedTask.assignedEmployeeId)
          : user?.id;
        if (employeeId) {
          created = await adminApi.createSupportRequest({ ...payload, employee_id: employeeId });
        } else {
          created = await employeeApi.createSupportRequest(payload);
        }
      } else {
        created = await employeeApi.createSupportRequest(payload);
      }
      if (created) {
        setSupportRequests((prev) => prev.map((r) => (r.id === localId ? mapApiSupportRequest(created) : r)));
      }
      if (selectedBooking?.id) {
        setProjectActivityLogById((p) =>
          pushActivityEntry(p, String(selectedBooking.id), {
            at: new Date().toISOString(),
            byName: user?.name || '—',
            changes: [
              {
                field: 'طلب دعم',
                fromLabel: '—',
                toLabel: title,
              },
            ],
          })
        );
      }
    } catch (err) {
      alertFromResponse(err, 'فشل إرسال طلب الدعم');
      setSupportRequests((prev) => prev.filter((r) => r.id !== localId));
    }

    setRequestForm(null);
  };

  /** إرسال الطلب للمدير: يمكن عبر /admin إن وُجد tasks.edit؛ إشعار الموظف يمرّ دائماً بـ /supervisor */
  const putSupervisorForwardToAdmin = (id, data) =>
    hasPermission('tasks.edit')
      ? adminApi.updateSupportRequest(id, data)
      : supervisorApi.updateSupportRequest(id, data);

  const supervisorForwardToAdminFlow = async (sr) => {
    try {
      const res = await putSupervisorForwardToAdmin(Number(sr.id), { action: 'forward_to_admin' });
      patchSupportInState(res);
    } catch (err) {
      alertFromResponse(err, 'تعذّر إرسال الطلب للمدير');
    }
  };

  const adminEscalateToSuperAdmin = async (sr) => {
    const msg = typeof window !== 'undefined' ? window.prompt('ملاحظة للمدير العام (اختياري):', '') : '';
    try {
      const res = await adminApi.updateSupportRequest(Number(sr.id), {
        action: 'escalate_super_admin',
        message: msg || undefined,
      });
      patchSupportInState(res);
    } catch (err) {
      alertFromResponse(err, 'تعذّر التصعيد للمدير العام');
    }
  };

  const adminRecordSupportDecision = async (sr, decision) => {
    const msg = typeof window !== 'undefined' ? window.prompt('تفاصيل القرار (يُحفظ عند المدير؛ التسليم للمشرف بزر منفصل):', '') : '';
    try {
      const res = await adminApi.updateSupportRequest(Number(sr.id), {
        action: 'record_decision',
        admin_decision: decision,
        message: msg || undefined,
      });
      patchSupportInState(res);
    } catch (err) {
      alertFromResponse(err, 'تعذّر حفظ القرار');
    }
  };

  const adminForwardDecisionToSupervisor = async (sr) => {
    if (sr.workflowStatus !== 'pending_admin') {
      alert(
        'تسليم النتيجة للمشرف يكون فقط عندما يكون الطلب «عند المدير». إن ظهر لك أن دور المدير انتهى، فالطلب عند المشرف — سجّل دخولك كمشرف لإبلاغ الموظف وإغلاق الطلب، ولا حاجة لضغط التسليم مرة أخرى.'
      );
      return;
    }
    if (!sr.adminDecision) {
      alert('سجّل قرار المدير أولاً (توفير المنتج أو إلغاء الحجز) ثم اضغط تسليم للمشرف.');
      return;
    }
    const idKey = String(sr.id);
    if (supportForwardLoadingId === idKey) return;
    setSupportForwardLoadingId(idKey);
    try {
      const res = await adminApi.updateSupportRequest(Number(sr.id), { action: 'forward_decision_to_supervisor' });
      patchSupportInState(res);
    } catch (err) {
      alertFromResponse(err, 'تعذّر تسليم الطلب للمشرف');
    } finally {
      setSupportForwardLoadingId(null);
    }
  };

  const superAdminRecordResolution = async (sr) => {
    const text = String(superAdminResolutionTexts[sr.id] ?? sr.superAdminMessage ?? '').trim();
    if (!text) {
      alert('اكتب قرار المدير العام في المربع ثم اضغط حفظ القرار.');
      return;
    }
    try {
      const res = await superAdminApi.updateSupportRequest(Number(sr.id), {
        action: 'record_resolution',
        message: text,
      });
      patchSupportInState(res);
    } catch (err) {
      alertFromResponse(err, 'تعذّر حفظ قرار المدير العام');
    }
  };

  const superAdminForwardToSupervisor = async (sr) => {
    if (sr.workflowStatus !== 'pending_super_admin') {
      alert('تسليم قرار المدير العام للمشرف متاح فقط أثناء وجود الطلب عند المدير العام.');
      return;
    }
    const idKey = String(sr.id);
    if (supportForwardLoadingId === idKey) return;
    setSupportForwardLoadingId(idKey);
    try {
      const res = await superAdminApi.updateSupportRequest(Number(sr.id), { action: 'forward_to_supervisor' });
      patchSupportInState(res);
    } catch (err) {
      alertFromResponse(err, 'تعذّر تسليم الطلب للمشرف');
    } finally {
      setSupportForwardLoadingId(null);
    }
  };

  const supervisorSaveEmployeeMessage = async (sr) => {
    const text = supportNotifyTexts[sr.id] ?? '';
    try {
      const res = await supervisorApi.updateSupportRequest(Number(sr.id), {
        action: 'save_employee_message',
        message: text,
      });
      patchSupportInState(res);
    } catch (err) {
      alertFromResponse(err, 'تعذّر حفظ الرسالة');
    }
  };

  const supervisorCloseRequestFlow = async (sr) => {
    const text = supportNotifyTexts[sr.id] ?? '';
    try {
      const res = await supervisorApi.updateSupportRequest(Number(sr.id), {
        action: 'close_request',
        message: text.trim() || undefined,
      });
      patchSupportInState(res);
      setSupportNotifyTexts((t) => {
        const n = { ...t };
        delete n[sr.id];
        return n;
      });
    } catch (err) {
      alertFromResponse(err, 'تعذّر إغلاق الطلب');
    }
  };

  // Bookings
  const updateBookingStatus = async (id, status) => {
    const prevBooking = (bookings || []).find((b) => String(b.id) === String(id));
    let rollbackStatus = null;

    if (prevBooking && prevBooking.status !== status) {
      const nextOptimistic = { ...prevBooking, status };
      const optimisticChanges = buildBookingFieldDiffs(
        prevBooking,
        nextOptimistic,
        STATUS_OPTIONS_BOOKING
      );
      if (optimisticChanges.length) {
        const nowIso = new Date().toISOString();
        setProjectActivityLogById((p) =>
          pushActivityEntry(p, String(id), {
            at: nowIso,
            byName: user?.name || '—',
            changes: optimisticChanges,
            optimistic: true,
          })
        );
      }
    }

    setBookings((prev) => {
      const list = Array.isArray(prev) ? prev : [];
      return list.map((b) => {
        if (String(b.id) !== String(id)) return b;
        rollbackStatus = b.status;
        return { ...b, status };
      });
    });
    try {
      let res;
      if (hasPermission('bookings.changeStatus')) {
        res = await adminApi.updateBooking(id, { status: bookingStatusToApi(status) });
      } else {
        const deny = new Error('no_booking_status_permission');
        deny.code = 'NO_BOOKING_STATUS_PERMISSION';
        throw deny;
      }
      const raw = res && typeof res === 'object' && !Array.isArray(res) ? res.data ?? res : null;
      const canMap = raw && raw.id != null;
      setBookings((prev) => {
        const list = Array.isArray(prev) ? prev : [];
        return list.map((b) => {
          if (String(b.id) !== String(id)) return b;
          const merged = canMap ? { ...b, ...mapApiBooking(raw) } : { ...b, status };
          return { ...merged, status };
        });
      });
      const mapped = canMap ? mapApiBooking(raw) : null;
      const nextBooking =
        prevBooking && (mapped ? { ...prevBooking, ...mapped, status } : { ...prevBooking, status });
      const changes =
        prevBooking && nextBooking
          ? buildBookingFieldDiffs(prevBooking, nextBooking, STATUS_OPTIONS_BOOKING)
          : [];
      const atIso =
        (mapped && mapped.updatedAt) ||
        (typeof raw?.updated_at === 'string' ? raw.updated_at : null) ||
        new Date().toISOString();
      const byName = (mapped && mapped.updatedByName) || user?.name || '—';
      setProjectActivityLogById((p) =>
        replaceOrMergeOptimisticActivity(p, String(id), { at: atIso, byName, changes })
      );
      await syncTasksStatusFromBooking(String(id), status);
      void refreshBookingsFromAPI?.().catch(() => {});
    } catch (err) {
      if (err?.code === 'NO_BOOKING_STATUS_PERMISSION') {
        alert('لا تملك صلاحية تغيير حالة المشروع');
      } else {
        alertApiError(err, 'فشل تحديث حالة المشروع');
      }
      setProjectActivityLogById((p) => removeOptimisticHead(p, String(id)));
      if (rollbackStatus != null) {
        setBookings((prev) => {
          const list = Array.isArray(prev) ? prev : [];
          return list.map((b) =>
            String(b.id) === String(id) ? { ...b, status: rollbackStatus } : b
          );
        });
      }
      void refreshBookingsFromAPI?.().catch(() => {});
    }
  };

  /** الموظف: تم الانتهاء → إرسال المشروع لقيد المراجعة */
  const openCompletionPledgeDialog = (id) => {
    setCompletionPledgeAccepted(false);
    setCompletionPledgeBookingId(String(id));
  };

  const closeCompletionPledgeDialog = () => {
    setCompletionPledgeBookingId(null);
    setCompletionPledgeAccepted(false);
  };

  const confirmCompletionPledge = () => {
    if (!completionPledgeAccepted || !completionPledgeBookingId) return;
    const id = completionPledgeBookingId;
    closeCompletionPledgeDialog();
    void employeeSubmitBookingForReview(id);
  };

  const employeeSubmitBookingForReview = async (id) => {
    const prevBooking = (bookings || []).find((b) => String(b.id) === String(id));
    if (!prevBooking || prevBooking.status !== 'in_progress') {
      alert('لا يمكن إرسال المشروع للمراجعة إلا وهو قيد التنفيذ');
      return;
    }
    const idKey = String(id);
    if (bookingCompletionLoadingId === idKey) return;
    setBookingCompletionLoadingId(idKey);

    const nextStatus = 'pending';
    const optimisticChanges = [
      {
        field: 'حالة المشروع',
        fromLabel: getBookingStatusLabel('in_progress', STATUS_OPTIONS_BOOKING),
        toLabel: getBookingStatusLabel('pending', STATUS_OPTIONS_BOOKING),
      },
    ];
    const nowIso = new Date().toISOString();
    setProjectActivityLogById((p) =>
      pushActivityEntry(p, idKey, {
        at: nowIso,
        byName: user?.name || '—',
        changes: optimisticChanges,
        optimistic: true,
      })
    );
    setBookings((prev) =>
      (prev || []).map((b) =>
        String(b.id) === idKey
          ? { ...b, status: nextStatus, employeeCompletedAt: nowIso }
          : b
      )
    );

    try {
      const res = hasPermission('bookings.changeStatus')
        ? await adminApi.submitBookingForReview(id)
        : await employeeApi.completeAssignedBooking(id);
      const raw = res && typeof res === 'object' && !Array.isArray(res) ? res.data ?? res : null;
      const mapped = raw && raw.id != null ? mapApiBooking(raw) : null;
      if (mapped) {
        setBookings((prev) =>
          (prev || []).map((b) => (String(b.id) === idKey ? { ...b, ...mapped } : b))
        );
      }
      setProjectActivityLogById((p) =>
        replaceOrMergeOptimisticActivity(p, idKey, {
          at: mapped?.updatedAt || nowIso,
          byName: user?.name || '—',
          changes: optimisticChanges,
        })
      );
      patchTasksForBooking(idKey, 'completed');
    } catch (err) {
      alertApiError(err, 'تعذّر إرسال المشروع للمراجعة');
      setProjectActivityLogById((p) => removeOptimisticHead(p, idKey));
      setBookings((prev) =>
        (prev || []).map((b) => (String(b.id) === idKey ? prevBooking : b))
      );
    } finally {
      setBookingCompletionLoadingId(null);
      void refreshBookingsFromAPI?.().catch(() => {});
    }
  };

  /** مشرف/مدير: فتح تعهد الاعتماد */
  const openApprovalPledgeDialog = (id) => {
    setApprovalPledgeAccepted(false);
    setApprovalPledgeBookingId(String(id));
  };

  const closeApprovalPledgeDialog = () => {
    setApprovalPledgeBookingId(null);
    setApprovalPledgeAccepted(false);
  };

  const confirmApprovalPledge = () => {
    if (!approvalPledgeAccepted || !approvalPledgeBookingId) return;
    const id = approvalPledgeBookingId;
    closeApprovalPledgeDialog();
    void approveBookingCompletionFlow(id);
  };

  /** مشرف/مدير: اعتماد مشروع قيد المراجعة بعد إتمام الموظف */
  const approveBookingCompletionFlow = async (id) => {
    const prevBooking = (bookings || []).find((b) => String(b.id) === String(id));
    if (!prevBooking?.employeeCompletedAt || prevBooking.status !== 'pending') {
      alert('لا يوجد طلب مراجعة إتمام على هذا المشروع');
      return;
    }
    const idKey = String(id);
    if (bookingCompletionLoadingId === idKey) return;
    setBookingCompletionLoadingId(idKey);

    const nextStatus = 'completed';
    const optimisticChanges = [
      {
        field: 'حالة المشروع',
        fromLabel: getBookingStatusLabel('pending', STATUS_OPTIONS_BOOKING),
        toLabel: getBookingStatusLabel(nextStatus, STATUS_OPTIONS_BOOKING),
      },
    ];
    const nowIso = new Date().toISOString();
    setProjectActivityLogById((p) =>
      pushActivityEntry(p, idKey, {
        at: nowIso,
        byName: user?.name || '—',
        changes: optimisticChanges,
        optimistic: true,
      })
    );
    setBookings((prev) =>
      (prev || []).map((b) =>
        String(b.id) === idKey ? { ...b, status: nextStatus } : b
      )
    );

    try {
      const res = await adminApi.reviewBookingCompletion(id);
      const raw = res && typeof res === 'object' && !Array.isArray(res) ? res.data ?? res : null;
      const mapped = raw && raw.id != null ? mapApiBooking(raw) : null;
      if (mapped) {
        setBookings((prev) =>
          (prev || []).map((b) => (String(b.id) === idKey ? { ...b, ...mapped } : b))
        );
      }
      setProjectActivityLogById((p) =>
        replaceOrMergeOptimisticActivity(p, idKey, {
          at: mapped?.updatedAt || nowIso,
          byName: user?.name || '—',
          changes: optimisticChanges,
        })
      );
      patchTasksForBooking(idKey, 'completed');
      releaseProductsForBooking(idKey);
      setApprovalSuccessBookingId(idKey);
    } catch (err) {
      alertApiError(err, 'تعذّر اعتماد المشروع');
      setProjectActivityLogById((p) => removeOptimisticHead(p, idKey));
      setBookings((prev) =>
        (prev || []).map((b) => (String(b.id) === idKey ? prevBooking : b))
      );
    } finally {
      setBookingCompletionLoadingId(null);
      void refreshBookingsFromAPI?.().catch(() => {});
    }
  };

  const addBooking = () => {
    setBookingForm({ id: null, name: '', mobile: '', email: '', subject: '', dateFrom: '', dateTo: '', time: '', status: 'pending', message: '', type: '' });
    setSelectedBookingId(null);
  };
  const editBooking = (b) => {
    setBookingForm({ ...b, type: b.type || inferBookingType(b.subject) });
    selectTab('projects');
    setSelectedBookingId(null);
  };
  const cancelBookingForm = () => setBookingForm(null);
  const saveBooking = async () => {
    if (bookingSaveInFlight.current || bookingSaveLoading) return;
    // حقل واحد للتواصل: إما بريد أو جوال — نرسل القيمة للحقل المناسب فقط
    const contact = (bookingForm?.mobile || bookingForm?.email || '').trim();
    const hasContact = !!contact;
    if (!bookingForm?.name?.trim() || !hasContact) return;
    bookingSaveInFlight.current = true;
    setBookingSaveLoading(true);
    const isEmail = contact.includes('@');
    const apiPayload = {
      name:           bookingForm.name.trim(),
      phone:          isEmail ? null : contact,
      email:          isEmail ? contact : null,
      event_type:     bookingForm.subject?.trim() || null,
      preferred_date: bookingForm.dateFrom || null,
      end_date:       bookingForm.dateTo || null,
      time:           bookingForm.time?.trim() || null,
      message:        bookingForm.message?.trim() || null,
      status:         bookingStatusToApi(bookingForm.status || 'pending'),
    };
    if (bookingForm.id) {
      // تعديل
      const prevBooking = (bookings || []).find((x) => String(x.id) === String(bookingForm.id));
      if (prevBooking) {
        const nextDraft = { ...prevBooking, ...bookingForm, status: bookingForm.status };
        const draftChanges = buildBookingFieldDiffs(prevBooking, nextDraft, STATUS_OPTIONS_BOOKING);
        if (draftChanges.length) {
          setProjectActivityLogById((p) =>
            pushActivityEntry(p, String(bookingForm.id), {
              at: new Date().toISOString(),
              byName: user?.name || '—',
              changes: draftChanges,
              optimistic: true,
            })
          );
        }
      }
      setBookings((prev) =>
        prev.map((x) => (String(x.id) === String(bookingForm.id) ? { ...bookingForm } : x))
      );
      try {
        const res = await adminApi.updateBooking(bookingForm.id, apiPayload);
        const raw = res && typeof res === 'object' && !Array.isArray(res) ? res.data ?? res : null;
        if (raw && raw.id != null) {
          const mapped = mapApiBooking(raw);
          const nextBooking = {
            ...bookingForm,
            ...mapped,
            status: mapped.status ?? bookingForm.status,
          };
          setBookings((prev) =>
            prev.map((x) =>
              String(x.id) === String(bookingForm.id) ? nextBooking : x
            )
          );
          if (prevBooking) {
            const changes = buildBookingFieldDiffs(prevBooking, nextBooking, STATUS_OPTIONS_BOOKING);
            const atIso = mapped.updatedAt || new Date().toISOString();
            const byName = mapped.updatedByName || user?.name || '—';
            setProjectActivityLogById((p) =>
              replaceOrMergeOptimisticActivity(p, String(bookingForm.id), { at: atIso, byName, changes })
            );
          }
          const finalSt = mapped.status ?? bookingForm.status;
          if (prevBooking && prevBooking.status !== finalSt) {
            await syncTasksStatusFromBooking(String(bookingForm.id), finalSt);
          }
        }
      } catch (err) {
        setProjectActivityLogById((p) => removeOptimisticHead(p, String(bookingForm.id)));
        alertApiError(err, 'فشل تحديث المشروع');
        return;
      } finally {
        bookingSaveInFlight.current = false;
        setBookingSaveLoading(false);
      }
    } else {
      // إضافة جديد: نعرض المشروع فوراً من ردّ الـ POST دون انتظار جلب القائمة الكاملة
      try {
        const created = await adminApi.createBooking(apiPayload);
        const raw =
          created && typeof created === 'object' && !Array.isArray(created)
            ? created.data ?? created
            : null;
        if (raw != null && raw.id != null) {
          const mapped = mapApiBooking(raw);
          setBookings((prev) => {
            const list = Array.isArray(prev) ? prev : [];
            const idStr = String(mapped.id);
            return [mapped, ...list.filter((b) => String(b.id) !== idStr)];
          });
        }
      } catch (err) {
        if (silenceClientError(err)) {
          return;
        }
        const data = err?.response?.data ?? err?.data ?? {};
        const msg = data?.message;
        const errors = data?.errors;
        if (errors && typeof errors === 'object') {
          const first = Object.entries(errors)[0];
          alert(first ? `${first[0]}: ${Array.isArray(first[1]) ? first[1][0] : first[1]}` : 'خطأ في التحقق من البيانات');
        } else if (msg) {
          alert(msg);
        } else {
          alert('فشل إضافة المشروع. تحقق من البيانات (مثلاً رقم الجوال بصيغة 05xxxxxxxx).');
        }
        return;
      } finally {
        bookingSaveInFlight.current = false;
        setBookingSaveLoading(false);
      }
    }
    // مزامنة القائمة مع السيرفر فقط لمن يستلم من GET كل الحجوزات (مثل AdminBookingController: bookings.view + bookings.edit).
    // إذا استدعيناها لمن يرى «مشاريعي» فقط (حجوزات فيها مهمة له)، يُستبعد المشروع الجديد قبل إنشاء مهمة فيختفي بعد ثوانٍ.
    const seesFullBookingList =
      hasPermission('bookings.view') && hasPermission('bookings.edit');
    if (seesFullBookingList) {
      void refreshBookingsFromAPI?.().catch(() => {});
    }
    setBookingForm(null);
  };
  const deleteBooking = async (id) => {
    if (!window.confirm('هل أنت متأكد من حذف هذا المشروع؟')) return;
    try {
      await adminApi.deleteBooking(id);
      setBookings((prev) => prev.filter((b) => String(b.id) !== String(id)));
      setBookingForm((f) => (String(f?.id) === String(id) ? null : f));
    } catch (err) {
      // 404 = السجل غير موجود في السيرفر (ليست مشكلة صلاحية؛ الصلاحية تُرجع 403)
      if (err?.status === 404) {
        alert(
          'هذا المشروع غير موجود على السيرفر (رقم قديم، أو حُذف مسبقاً، أو قاعدة بيانات مختلفة). سيتم تحديث القائمة.'
        );
        try {
          await refreshBookingsFromAPI?.();
        } catch (_) {}
        return;
      }
      alertApiError(err, 'فشل حذف المشروع');
    }
  };

  // ─── خدمات نموذج الحجز (قائمة مستقلة) ───────────────────────────────
  useEffect(() => {
    if (activeTab !== 'bookingServices' || !hasPermission('booking_services.view')) return;
    if ((bookingServiceOptions || []).length > 0) {
      void refreshBookingServicesFromAPI?.();
      return;
    }
    let cancelled = false;
    setBookingServicesLoading(true);
    void refreshBookingServicesFromAPI?.()
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setBookingServicesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeTab]);

  const addBookingService = () => setBookingServiceForm({ id: null, title: '', departmentId: '', is_active: true });
  const editBookingService = (x) => setBookingServiceForm({
    id: x.id,
    title: x.title || '',
    departmentId: x.department_id != null ? String(x.department_id) : (x.departmentId || ''),
    is_active: x.is_active !== false,
  });
  const cancelBookingServiceForm = () => setBookingServiceForm(null);
  const saveBookingService = async () => {
    if (!bookingServiceForm?.title?.trim()) { alert('اكتب اسم الخدمة'); return; }
    if (!bookingServiceForm?.departmentId) { alert('اختر القسم الذي تذهب له هذه الخدمة.'); return; }
    const payload = {
      title: bookingServiceForm.title.trim(),
      order: 0,
      department_id: Number(bookingServiceForm.departmentId),
      is_active: bookingServiceForm.is_active === true,
    };
    try {
      if (bookingServiceForm.id) {
        await adminApi.updateBookingService(bookingServiceForm.id, payload);
        setBookingServiceOptions((prev) => prev.map((p) => (String(p.id) === String(bookingServiceForm.id) ? { ...p, ...payload } : p)));
      } else {
        const created = await adminApi.createBookingService(payload);
        const id = created?.id || created?.data?.id || created?.service_id || created?.option_id || null;
        const newId = id || String(Date.now());
        setBookingServiceOptions((prev) => [...prev, { id: newId, ...payload }]);
      }
      setBookingServiceForm(null);
      void refreshBookingServicesFromAPI?.();
    } catch (err) {
      alertApiError(err, 'فشل حفظ خدمة الحجز');
    }
  };
  const deleteBookingService = async (id) => {
    if (!window.confirm('هل أنت متأكد من حذف هذه الخدمة من نموذج الحجز؟')) return;
    setBookingServiceOptions((prev) => prev.filter((x) => String(x.id) !== String(id)));
    try {
      await adminApi.deleteBookingService(id);
    } catch (err) {
      alertApiError(err, 'فشل حذف خدمة الحجز');
      void refreshBookingServicesFromAPI?.();
    }
  };

  // Services, Articles, Gallery, VirtualEvents (unchanged logic, keep compact)
  const triggerServiceFile = () => serviceFileRef.current?.click();
  const triggerArticleFile = () => articleFileRef.current?.click();
  const addService = () => setServiceForm({ id: null, title: '', desc: '', customImage: '', hasGallery: false, youtube: '' });
  const editService = (s) => setServiceForm({ ...s, customImage: s.customImage || '', youtube: typeof s.youtube === 'string' ? s.youtube : '' });
  const cancelServiceForm = () => setServiceForm(null);
  const saveService = async () => {
    if (!serviceForm?.title?.trim()) return;
    const frontPayload = { title: serviceForm.title, desc: serviceForm.desc, customImage: serviceForm.customImage || '', hasGallery: serviceForm.hasGallery ?? false, youtube: typeof serviceForm.youtube === 'string' ? serviceForm.youtube : '' };
    const apiPayload = { title: serviceForm.title, description: serviceForm.desc, image: serviceForm.customImage || '', youtube: typeof serviceForm.youtube === 'string' ? serviceForm.youtube : '' };
    if (serviceForm.id) {
      setServices((prev) => prev.map((x) => (x.id === serviceForm.id ? { ...x, ...frontPayload } : x)));
      try {
        await adminApi.updateService(serviceForm.id, apiPayload);
      } catch (err) {
        alertApiError(err, 'فشل حفظ الخدمة');
        return;
      }
    } else {
      let newId = Date.now();
      try {
        const created = await adminApi.createService(apiPayload);
        newId = created?.id || newId;
      } catch (err) {
        alertApiError(err, 'فشل إضافة الخدمة');
        return;
      }
      setServices((prev) => [...prev, { id: newId, ...frontPayload }]);
    }
    setServiceForm(null);
  };
  const deleteService = async (id) => {
    if (!window.confirm('هل أنت متأكد من حذف هذه الخدمة؟')) return;
    setServices((prev) => prev.filter((x) => x.id !== id));
    try {
      await adminApi.deleteService(id);
    } catch (err) {
      alertApiError(err, 'فشل حذف الخدمة');
    }
  };
  const onServiceImageChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressAndReadAsDataUrl(file);
      setServiceForm((f) => (f ? { ...f, customImage: dataUrl } : f));
    } catch (_) {}
    e.target.value = '';
  };
  const removeServiceImage = () => setServiceForm((f) => (f ? { ...f, customImage: '' } : f));

  // Gallery removed — الصور صارت حسب كل خدمة داخل "عرض الفعاليات"

  const addVirtualEvent = (serviceId = null) => setVirtualEventForm({ id: null, title: '', image: '', file: null, serviceId });
  const editVirtualEvent = (item) => setVirtualEventForm({ ...item, image: item.image || '', file: null, serviceId: item.serviceId ?? null });
  const cancelVirtualEventForm = () => setVirtualEventForm(null);
  const saveVirtualEvent = async () => {
    if (!virtualEventForm) return;
    if (!virtualEventForm.id && !virtualEventForm.file) return;
    if (!virtualEventForm.serviceId) return;
    try {
      if (virtualEventForm.id) {
        const dataUrl = virtualEventForm.file ? await compressAndReadAsDataUrl(virtualEventForm.file) : null;
        const updated = await adminApi.updateServiceEventImage(virtualEventForm.id, dataUrl || virtualEventForm.image || '', virtualEventForm.title || '');
        setVirtualEventsItems((prev) =>
          prev.map((x) =>
            x.id === updated.id
              ? {
                  id: updated.id,
                  title: updated.title || '',
                  image: updated.url || updated.path || '',
                  serviceId: updated.service_id != null ? String(updated.service_id) : (virtualEventForm.serviceId ?? null),
                }
              : x
          )
        );
      } else {
        const dataUrl = await compressAndReadAsDataUrl(virtualEventForm.file);
        const created = await adminApi.createServiceEventImage(virtualEventForm.serviceId, dataUrl, virtualEventForm.title || '');
        setVirtualEventsItems((prev) => [
          ...prev,
          {
            id: created.id,
            title: created.title || '',
            image: created.url || created.path || '',
            serviceId: created.service_id != null ? String(created.service_id) : (virtualEventForm.serviceId ?? null),
          },
        ]);
      }
    } catch (err) {
      if (silenceClientError(err)) {
        setVirtualEventForm(null);
        return;
      }
      console.error(err);
      const msg = err?.data?.message || (err?.data?.errors ? JSON.stringify(err.data.errors) : '') || 'فشل رفع الصورة';
      alert(msg);
    }
    setVirtualEventForm(null);
  };
  const deleteVirtualEvent = async (id) => {
    if (id == null || id === '' || String(id) === 'undefined') return;
    try {
      await adminApi.deleteServiceEventImage(id);
      setVirtualEventsItems((prev) => prev.filter((x) => x.id !== id));
    } catch (err) {
      // لو الصورة غير موجودة بالسيرفر (404) لا نعتبرها خطأ للمستخدم
      if (err?.status === 404) {
        setVirtualEventsItems((prev) => prev.filter((x) => x.id !== id));
        return;
      }
      if (silenceClientError(err)) return;
      console.error(err);
      const msg = err?.data?.message || (err?.data?.errors ? JSON.stringify(err.data.errors) : '') || 'فشل حذف الصورة';
      alert(msg);
    }
  };
  const onVirtualEventImageChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressAndReadAsDataUrl(file);
      setVirtualEventForm((f) => (f ? { ...f, image: dataUrl, file } : f));
    } catch (_) {
      setVirtualEventForm((f) => (f ? { ...f, file } : f));
    }
    e.target.value = '';
  };
  const removeVirtualEventImage = () => setVirtualEventForm((f) => (f ? { ...f, image: '', file: null } : f));

  const addArticle = () => setArticleForm({ id: null, title: '', category: '', date: '', snippet: '', image: '', content: '' });
  const editArticle = (a) => setArticleForm({ ...a, image: a.image || '', content: a.content || '' });
  const cancelArticleForm = () => setArticleForm(null);
  const saveArticle = async () => {
    if (!articleForm?.title?.trim()) return;
    const frontPayload = { title: articleForm.title, category: articleForm.category, date: articleForm.date, snippet: articleForm.snippet, image: articleForm.image, content: articleForm.content || '' };
    const apiPayload = { title: articleForm.title, excerpt: articleForm.snippet, content: articleForm.content || '', image: articleForm.image || '' };
    if (articleForm.id) {
      setArticles((prev) => prev.map((x) => (x.id === articleForm.id ? { ...x, ...frontPayload } : x)));
      try {
        await adminApi.updateBlog(articleForm.id, apiPayload);
      } catch (err) {
        alertApiError(err, 'فشل حفظ المقال');
        return;
      }
    } else {
      let newId = Date.now();
      try {
        const created = await adminApi.createBlog(apiPayload);
        newId = created?.id || newId;
      } catch (err) {
        alertApiError(err, 'فشل إضافة المقال');
        return;
      }
      setArticles((prev) => [...prev, { id: newId, ...frontPayload }]);
    }
    setArticleForm(null);
  };
  const deleteArticle = async (id) => {
    if (!window.confirm('هل أنت متأكد من حذف هذا المقال؟')) return;
    setArticles((prev) => prev.filter((x) => x.id !== id));
    try {
      await adminApi.deleteBlog(id);
    } catch (err) {
      alertApiError(err, 'فشل حذف المقال');
    }
  };
  const onArticleImageChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressAndReadAsDataUrl(file);
      setArticleForm((f) => (f ? { ...f, image: dataUrl } : f));
    } catch (_) {}
    e.target.value = '';
  };
  const removeArticleImage = () => setArticleForm((f) => (f ? { ...f, image: '' } : f));

  // Departments (Admin only)
  const addDepartment = () => setDepartmentForm({ id: null, name: '', supervisorId: '' });
  const editDepartment = (d) => setDepartmentForm({ ...d });
  const cancelDepartmentForm = () => setDepartmentForm(null);
  const saveDepartment = async () => {
    if (!departmentForm?.name?.trim()) return;
    if (!departmentForm?.supervisorId) {
      alert('حدد مشرف القسم أولاً.');
      return;
    }
    const supIdStr = String(departmentForm.supervisorId);
    const sup =
      (users || []).find((u) => String(u.id) === supIdStr) ||
      (users || []).find((u) => String(u.id) === String(Number(supIdStr)));
    const supName = sup?.name || sup?.email || '';
    if (departmentForm.id) {
      setDepartments((prev) =>
        prev.map((x) =>
          x.id === departmentForm.id
            ? { ...x, name: departmentForm.name, supervisorId: supIdStr, supervisorName: supName }
            : x
        )
      );
      try {
        const updated = await adminApi.updateDepartment(departmentForm.id, {
          name: departmentForm.name,
          supervisor_id: Number(departmentForm.supervisorId),
        });
        // السيرفر يرجع supervisor_name — نطابقه إن توفر
        if (updated && typeof updated === 'object') {
          const supervisorId = updated.supervisor_id != null ? String(updated.supervisor_id) : supIdStr;
          const supervisorName = updated.supervisor_name || supName;
          setDepartments((prev) =>
            prev.map((x) =>
              x.id === departmentForm.id ? { ...x, supervisorId, supervisorName } : x
            )
          );
        }
      } catch (err) {
        alertApiError(err, 'فشل حفظ القسم');
        return;
      }
    } else {
      let newId = 'dept-' + Date.now();
      let payload = null;
      try {
        const created = await adminApi.createDepartment({
          name: departmentForm.name,
          supervisor_id: Number(departmentForm.supervisorId),
        });
        payload = created && typeof created === 'object' ? created : null;
        newId = String(payload?.id || created?.id || newId);
      } catch (err) {
        alertApiError(err, 'فشل إضافة القسم');
        return;
      }
      setDepartments((prev) => [
        ...prev,
        {
          id: newId,
          name: departmentForm.name,
          supervisorId: payload?.supervisor_id != null ? String(payload.supervisor_id) : supIdStr,
          supervisorName: payload?.supervisor_name || supName,
        },
      ]);
    }
    setDepartmentForm(null);
  };
  const deleteDepartment = async (id) => {
    if (!hasPermission('departments.delete')) return;
    if (!window.confirm('هل أنت متأكد من حذف هذا القسم؟')) return;
    setDepartments((prev) => prev.filter((d) => d.id !== id));
    try {
      await adminApi.deleteDepartment(id);
    } catch (err) {
      alertApiError(err, 'فشل حذف القسم');
    }
  };

  // Products (Admin only) - use resources as products
  const addProduct = () => setProductForm({ id: null, name: '', description: '', image: '', quantity: 1, usageCap: {} });
  const editProduct = (p) => {
    setSelectedProductId(null);
    const q = Math.max(1, parseInt(String(p.quantity ?? 1), 10) || 1);
    setProductForm({ ...p, description: p.description || '', image: p.image || '', quantity: q, usageCap: p.usageCap || {} });
  };
  const cancelProductForm = () => { setProductForm(null); setSelectedProductId(null); };
  const saveProduct = async () => {
    if (!productForm?.name?.trim()) return;
    const qty = Math.max(1, parseInt(String(productForm.quantity), 10) || 1);
    const frontPayload = {
      name: productForm.name,
      description: productForm.description || '',
      image: productForm.image || '',
      quantity: qty,
      usageCap: productForm.usageCap || {},
    };
    const apiPayload = {
      name: productForm.name,
      description: productForm.description || '',
      image: productForm.image || '',
      category: 'general',
      quantity: qty,
      department_id: null,
    };
    if (productForm.id) {
      setResources((prev) => prev.map((x) => (x.id === productForm.id ? { ...x, ...frontPayload } : x)));
      try {
        await adminApi.updateProduct(productForm.id, apiPayload);
      } catch (err) {
        alertApiError(err, 'فشل حفظ المنتج');
        return;
      }
    } else {
      let newId = 'prod-' + Date.now();
      try {
        const created = await adminApi.createProduct(apiPayload);
        newId = String(created?.id || newId);
        const createdQty = Math.max(1, parseInt(String(created?.quantity ?? qty), 10) || qty);
        setResources((prev) => [...prev, { id: newId, ...frontPayload, quantity: createdQty }]);
      } catch (err) {
        alertApiError(err, 'فشل إضافة المنتج');
        return;
      }
    }
    setProductForm(null);
  };
  const deleteProduct = async (id) => {
    if (!hasPermission('products.delete')) return;
    if (!window.confirm('هل أنت متأكد من حذف هذا المنتج؟')) return;
    setResources((prev) => prev.filter((x) => x.id !== id));
    try {
      await adminApi.deleteProduct(id);
    } catch (err) {
      alertApiError(err, 'فشل حذف المنتج');
    }
  };
  const onProductImageChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressAndReadAsDataUrl(file);
      setProductForm((f) => (f ? { ...f, image: dataUrl } : f));
    } catch (_) {}
    e.target.value = '';
  };

  // Users (Admin only)
  const employeeRoleId = (roles || []).find((r) => String(r.name) === 'employee')?.id;
  const addUser = () => {
    setShowEmployeePassword(false);
    setUserFormEmailError('');
    setUserForm({ id: null, email: '', password: '', role: employeeRoleId ?? '', name: '', departmentId: '', mobile: '' });
  };
  const editUser = (u) => {
    setShowEmployeePassword(false);
    setUserFormEmailError('');
    const roleId = (roles || []).find((r) => String(r.name) === String(u.role) || String(r.id) === String(u.role))?.id ?? u.role;
    setUserForm({ ...u, password: '', role: roleId, departmentId: u.departmentId ?? '' });
  };
  const cancelUserForm = () => {
    setShowEmployeePassword(false);
    setUserFormEmailError('');
    setUserForm(null);
  };
  const firstFieldError = (errors, key) => {
    const v = errors?.[key];
    if (typeof v === 'string') return v;
    if (Array.isArray(v) && v.length) return v[0];
    return '';
  };
  /** تحقق بسيط يطابق أغلب حالات Laravel `email` ويمنع الطلب قبل الوصول للخادم */
  const isValidEmailFormat = (s) =>
    typeof s === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());
  /** رسالة Laravel لقاعدة unique على البريد (en) أو ترجمات شائعة — بدون مطابقة عريضة قد تُخطئ */
  const isEmailUniqueTakenMessage = (text) =>
    typeof text === 'string' &&
    (/already been taken/i.test(text) ||
      /مُستخدمة من قبل|مستخدمة من قبل|مسجل مسبقاً|مسجّل مسبقاً|من قِبل مستخدم آخر/i.test(text));
  const saveUser = async () => {
    if (!userForm?.email?.trim() || !userForm?.name?.trim()) return;
    const emailTrim = userForm.email.trim().toLowerCase();
    if (!isValidEmailFormat(emailTrim)) {
      setUserFormEmailError('أدخل بريداً إلكترونياً صالحاً (مثل name@example.com).');
      return;
    }
    setUserFormEmailError('');
    // التحقق من كلمة المرور عند الإنشاء
    if (!userForm.id) {
      if (!userForm.password?.trim()) { alert('كلمة المرور مطلوبة'); return; }
      if (userForm.password.trim().length < 6) { alert('كلمة المرور يجب أن تكون 6 أحرف على الأقل'); return; }
    }
    if (userForm.password && userForm.password.trim().length > 0 && userForm.password.trim().length < 6) {
      alert('كلمة المرور يجب أن تكون 6 أحرف على الأقل'); return;
    }
    const existingByEmail = (users || []).find((u) => String(u.email || '').toLowerCase() === emailTrim);
    const sameUser =
      userForm.id != null && existingByEmail && String(existingByEmail.id) === String(userForm.id);
    if (existingByEmail && !sameUser) {
      alert(`البريد مسجّل بالفعل لـ "${existingByEmail.name || 'موظف آخر'}". اختر بريداً مختلفاً أو عدّل ذلك الموظف من القائمة.`);
      return;
    }
    const deptId = userForm.departmentId ? String(userForm.departmentId).trim() || null : null;
    const frontPayload = {
      email: emailTrim,
      role: userForm.role ?? employeeRoleId ?? 'employee',
      name: userForm.name.trim(),
      mobile: userForm.mobile?.trim() || '',
      departmentId: deptId,
    };
    const apiPayload = {
      name: userForm.name.trim(),
      email: emailTrim,
      phone: userForm.mobile?.trim() || '',
      is_admin: false,
      department_id: deptId ? Number(deptId) : null,
    };
    if (userForm.id) {
      // تحديث مستخدم موجود
      setUsers((prev) => prev.map((x) => (x.id === userForm.id ? { ...x, ...frontPayload } : x)));
      const updateData = { ...apiPayload };
      if (userForm.password?.trim()) updateData.password = userForm.password.trim();
      try {
        await adminApi.updateEmployee(userForm.id, updateData);
      } catch (err) {
        if (silenceClientError(err)) return;
        const msg = firstFieldError(err?.data?.errors, 'email') || err?.data?.message || '';
        if (msg) {
          setUserFormEmailError(
            isEmailUniqueTakenMessage(msg)
              ? 'هذا البريد مسجّل بالفعل لموظف آخر. تحقق من قائمة الموظفين.'
              : /valid email address/i.test(msg)
                ? 'أدخل بريداً إلكترونياً صالحاً (مثل name@example.com).'
                : 'خطأ: ' + msg,
          );
          return;
        }
      }
      if (userForm.role && /^\d+$/.test(String(userForm.role))) {
        try {
          await adminApi.updateUserRole(userForm.id, userForm.role);
        } catch (roleErr) {
          if (!silenceClientError(roleErr)) {
            alert(getApiError(roleErr, 'تم حفظ بيانات الموظف لكن فشل تحديث الدور (يحتاج صلاحية مدير عام).'));
          }
        }
      } else if (userForm.role) {
        // لا نرسل دوراً غير رقمي للسيرفر (API يتطلب roles.id)
        alert('تم حفظ بيانات الموظف، لكن لم يتم تحديث الدور لأن الدور المختار غير صالح. اختر دوراً من القائمة ثم احفظ.');
      }
    } else {
      // إنشاء مستخدم جديد — لا ندمج فشل تعيين الدور مع خطأ إنشاء الحساب (تجنّب إعادة المحاولة برسالة «بريد مكرر» بعد نجاح الإنشاء)
      let newId = String(Date.now());
      try {
        const created = await adminApi.createEmployee({ ...apiPayload, password: userForm.password.trim() });
        newId = String(created?.id || newId);
      } catch (err) {
        if (silenceClientError(err)) return;
        const errors = err?.data?.errors || {};
        const emailErr = firstFieldError(errors, 'email');
        const passErr = firstFieldError(errors, 'password');
        if (emailErr) {
          if (isEmailUniqueTakenMessage(emailErr)) {
            await refreshEmployeesFromAPI?.();
            setUserFormEmailError(
              'هذا البريد مسجّل مسبقاً في النظام. تم تحديث قائمة الموظفين — راجع القائمة أو جرّب بريداً آخر.',
            );
          } else {
            setUserFormEmailError(
              /valid email address/i.test(String(emailErr))
                ? 'أدخل بريداً إلكترونياً صالحاً (مثل name@example.com).'
                : 'البريد الإلكتروني: ' + emailErr,
            );
          }
          return;
        }
        if (passErr) {
          alert('كلمة المرور: ' + passErr);
          return;
        }
        const msg = err?.data?.message || 'حدث خطأ أثناء الحفظ';
        alert(msg);
        return;
      }
      if (userForm.role && /^\d+$/.test(String(userForm.role))) {
        try {
          await adminApi.updateUserRole(newId, userForm.role);
        } catch (roleErr) {
          if (!silenceClientError(roleErr)) {
            alert(
              getApiError(
                roleErr,
                'تم إنشاء الموظف لكن فشل تعيين الدور (يحتاج صلاحية مدير عام). يمكنك تعديل الدور لاحقاً.',
              ),
            );
          }
        }
      } else if (userForm.role) {
        alert('تم إنشاء الموظف، لكن لم يتم تعيين الدور لأن الدور المختار غير صالح. اختر دوراً من القائمة ثم احفظ.');
      }
      setUsers((prev) => [...prev, { id: newId, ...frontPayload, password: userForm.password }]);
    }
    setUserFormEmailError('');
    setUserForm(null);
  };
  const deleteUser = async (id) => {
    if (!hasPermission('users.delete')) return;
    if (!window.confirm('هل أنت متأكد من حذف هذا الموظف؟')) return;
    setUsers((prev) => prev.filter((u) => u.id !== id));
    try {
      await adminApi.deleteEmployee(id);
    } catch (err) {
      alertApiError(err, 'فشل حذف الموظف');
    }
  };

  // الأدوار: إدارة الأدوار وصلاحياتها
  // roleForm = { id, name, permissions, description } — يعرض الصلاحيات مباشرة عند الإضافة
  const addRole = () => setRoleForm({ id: null, name: '', description: '', permissions: { ...allPermsTrue } });
  const editRoleName = (r) => setRoleForm({ id: r.id, name: r.name, description: r.description || '', permissions: { ...r.permissions } });
  const cancelRoleForm = () => setRoleForm(null);
  const toggleRoleFormPermission = (key) => {
    setRoleForm((f) => ({ ...f, permissions: { ...f.permissions, [key]: !f.permissions[key] } }));
  };
  const setAllRoleFormGroupPermissions = (keys, value) => {
    setRoleForm((f) => {
      const updated = { ...f.permissions };
      keys.forEach((k) => { updated[k] = value; });
      return { ...f, permissions: updated };
    });
  };
  const saveRole = async () => {
    if (!roleForm?.name?.trim()) return;
    const payload = {
      name: roleForm.name.trim(),
      display_name_ar: (roleForm.description || roleForm.name || '').trim() || null,
      permissions: roleForm.permissions || {},
    };
    const isExistingId = roleForm.id && /^\d+$/.test(String(roleForm.id));
    try {
      if (isExistingId) {
        const updated = await adminApi.updateRole(roleForm.id, payload);
        setRoles((prev) => prev.map((r) => (sameRoleId(r.id, roleForm.id) ? { ...updated } : r)));
        if (updated?.name === user?.role || String(updated?.id) === String(user?.role)) {
          await refreshPermissions();
        }
      } else {
        const created = await adminApi.createRole(payload);
        setRoles((prev) => [...prev, created]);
      }
      setRoleForm(null);
    } catch (err) {
      alertFromResponse(err, 'فشل حفظ الدور');
    }
  };
  const deleteRole = async (id) => {
    if (!hasPermission('permissions.edit')) return;
    if (!window.confirm('هل أنت متأكد من حذف هذا الدور؟')) return;
    const isDbId = id && /^\d+$/.test(String(id));
    if (isDbId) {
      try {
        await adminApi.deleteRole(id);
      } catch (err) {
        alertApiError(err, 'فشل حذف الدور');
        return;
      }
    }
    setRoles((prev) => prev.filter((r) => !sameRoleId(r.id, id)));
    if (sameRoleId(permissionsPanel, id)) setPermissionsPanel(null);
  };
  const toggleRolePermission = (roleId, permKey) => {
    setRoles((prev) =>
      prev.map((r) =>
        sameRoleId(r.id, roleId)
          ? { ...r, permissions: { ...r.permissions, [permKey]: !r.permissions[permKey] } }
          : r
      )
    );
  };
  const setAllGroupPermissions = (roleId, keys, value) => {
    setRoles((prev) =>
      prev.map((r) => {
        if (!sameRoleId(r.id, roleId)) return r;
        const updated = { ...r.permissions };
        keys.forEach((k) => { updated[k] = value; });
        return { ...r, permissions: updated };
      })
    );
  };
  const saveRolePermissions = async (roleId) => {
    const r = (roles || []).find((x) => sameRoleId(x.id, roleId));
    if (!r) {
      alert('تعذّر العثور على الدور في القائمة.');
      return;
    }
    if (!/^\d+$/.test(String(roleId))) {
      alert('حفظ الصلاحيات يعمل فقط للأدوار المسجّلة في الخادم (معرّف رقمي). أنشئ الدور من الخادم أو حدّث الصفحة.');
      return;
    }
    const tok = getToken();
    if (!tok?.token?.trim()) {
      alert(
        import.meta.env.DEV
          ? 'لا يوجد توكن JWT في المتصفح. عند فشل تسجيل الدخول عبر الخادم (أو دخول وضع التطوير بدون API) يُمسح التوكن بينما تبقى جلستك ظاهرة — لذلك يظهر هذا التنبيه.\n\n' +
            '• لتطبيق الصلاحيات على السيرفر: شغّل الباكند وسجّل الدخول بنجاح من شاشة الدخول.\n' +
            '• تغييرات المربعات تُحفظ محلياً في الجهاز مع التنقل (IndexedDB) حتى بدون توكن.'
          : 'لا يوجد توكن أو انتهت الجلسة. سجّل الدخول مرة أخرى ثم اضغط «حفظ الصلاحيات».'
      );
      return;
    }
    try {
      const updated = await adminApi.updateRole(roleId, { permissions: r.permissions || {} });
      setRoles((prev) => prev.map((x) => (sameRoleId(x.id, roleId) ? { ...updated } : x)));
      setRolePermissionsMsg('تم حفظ الصلاحيات لهذا الدور.');
      setTimeout(() => setRolePermissionsMsg(''), 2500);
      const editedRole = (roles || []).find((x) => String(x.id) === String(roleId));
      if (
        editedRole &&
        (editedRole.name === user?.role || String(editedRole.id) === String(user?.role))
      ) {
        await refreshPermissions();
      }
    } catch (err) {
      alertFromResponse(err, 'فشل حفظ الصلاحيات');
    }
  };

  const deptName = (id) => (departments || []).find((d) => d.id === id)?.name || id;
  const userName = (id) => (users || []).find((u) => String(u.id) === String(id))?.name || id;

  /**
   * بحث محلي: رقم الطلب = معرّف الحجز في السيرفر (مطابقة تامة، بدون تشابه جزئي مثل 2 يطابق 12)
   * أو رقم التسلسل في الجدول (1، 2، 3…) بعد ترتيب المعرفات تصاعدياً
   * أو نص الخدمة (بحث جزئي في الاسم)
   */
  const filteredBookings = useMemo(() => {
    const raw = projectSearchQuery.trim();
    if (!raw) return visibleBookings;
    const q = raw.toLowerCase();
    const isDigitsOnly = /^\d+$/.test(raw);

    if (isDigitsOnly) {
      // بحث رقمي = معرّف المشروع فقط (تطابق تام)، بدون مطابقة "رقم الصف" في الجدول.
      return visibleBookings.filter((b) => String(b.id) === String(raw));
    }

    return visibleBookings.filter((b) => {
      const subject = String(b.subject || '').toLowerCase();
      const name = String(b.name || '').toLowerCase();
      const service = String(b.service || b.serviceTitle || '').toLowerCase();
      return subject.includes(q) || name.includes(q) || service.includes(q);
    });
  }, [visibleBookings, projectSearchQuery]);

  /** وقت آخر تحديث لكل مشروع (يستخدم للترتيب بالأحدث أولاً). */
  const bookingLastUpdateAtById = useMemo(() => {
    const nameOf = (id) => (users || []).find((u) => String(u.id) === String(id))?.name || id;
    const m = new Map();
    for (const b of filteredBookings || []) {
      const at = deriveBookingLastUpdateAt({
        booking: b,
        tasks,
        resources,
        productSelections,
        taskComments,
        supportRequests,
        users,
        userName: nameOf,
      });
      m.set(String(b.id), at);
    }
    return m;
  }, [filteredBookings, tasks, resources, productSelections, taskComments, supportRequests, users]);

  /** ترتيب الصفوف حسب آخر تعديل (الأحدث أولاً) ثم fallback بالـ id */
  const displayedBookings = useMemo(() => {
    return [...(filteredBookings || [])].sort((a, b) => {
      const aAt = bookingLastUpdateAtById.get(String(a.id));
      const bAt = bookingLastUpdateAtById.get(String(b.id));
      const aMs = aAt instanceof Date ? aAt.getTime() : 0;
      const bMs = bAt instanceof Date ? bAt.getTime() : 0;
      if (aMs !== bMs) return bMs - aMs;
      return Number(a.id) - Number(b.id);
    });
  }, [filteredBookings, bookingLastUpdateAtById]);

  const bookingLastUpdatesById = useMemo(() => {
    const nameOf = (id) => (users || []).find((u) => String(u.id) === String(id))?.name || id;
    const m = new Map();
    for (const b of displayedBookings) {
      m.set(
        String(b.id),
        deriveBookingLastUpdates({
          booking: b,
          tasks,
          resources,
          productSelections,
          taskComments,
          supportRequests,
          users,
          userName: nameOf,
        })
      );
    }
    return m;
  }, [displayedBookings, tasks, resources, productSelections, taskComments, supportRequests, users]);

  const roleName = (id) => {
    const r = (roles || []).find(
      (x) => x.id === id || String(x.id) === String(id) || x.name === id
    );
    return r ? (r.display_name_ar || r.description || r.name) : (ROLE_LABELS[id] || id);
  };

  // توكيل المهمة: فلترة المستخدمين بحسب دور الجلسة الحالية
  const isAssignableByCurrentRole = (u) => {
    const r = String(u?.role || '').toLowerCase();
    // المطلوب: إظهار الجميع في التوكيل، مع استثناء (admin + super_admin) فقط
    if (r === 'super_admin') return false;
    if (r === 'admin') return false;
    return true;
  };

  const visibleRoles = useMemo(
    () => (roles || []).filter((r) => r && r.name !== 'super_admin' && String(r.id) !== 'super_admin'),
    [roles]
  );

  const roleOptions = visibleRoles.map((r) => r.id);

  // ── الملف الشخصي ──────────────────────────────────────────────
  const saveProfileInfo = async () => {
    if (!profileForm?.name?.trim()) { setProfileMsg('الاسم مطلوب'); return; }
    const updatedFields = normalizeProfileFields({
      name: profileForm.name.trim(),
      mobile: profileForm.mobile?.trim() || '',
      email: profileForm.email?.trim() || '',
    });
    setUsers((prev) => prev.map((u) => u.id === user.id ? { ...u, ...updatedFields } : u));
    updateProfile(updatedFields);
    try {
      if (getToken()?.token) {
        await employeeApi.updateProfile({
          name: updatedFields.name,
          email: updatedFields.email,
          phone: updatedFields.mobile || null,
        });
      } else if (user?.id) {
        await adminApi.updateEmployee(user.id, { name: updatedFields.name, phone: updatedFields.mobile });
      }
    } catch (err) {
      setProfileMsg(extractApiErrorMessage(err, 'تعذّر حفظ المعلومات على السيرفر'));
      setTimeout(() => setProfileMsg(''), 4000);
      return;
    }
    setProfileMsg('✓ تم حفظ المعلومات بنجاح');
    setTimeout(() => setProfileMsg(''), 3000);
  };

  useEffect(() => {
    if (pwRecoveryTimer <= 0) return;
    const id = setTimeout(() => setPwRecoveryTimer((t) => t - 1), 1000);
    return () => clearTimeout(id);
  }, [pwRecoveryTimer]);

  const startPasswordRecovery = () => {
    const email = profileForm?.email?.trim() || user?.email || '';
    setPwRecoveryMode(true);
    setPwRecoveryStep('email');
    setPwRecoveryEmail(email);
    setPwRecoveryCode(['', '', '', '']);
    setPwRecoveryToken('');
    setPwRecoveryNew('');
    setPwRecoveryConfirm('');
    setPwForm({ current: '', next: '', confirm: '' });
    setPwMsg('كلمة المرور الحالية غير صحيحة. استعِدها عبر بريدك الإلكتروني.');
  };

  const cancelPasswordRecovery = () => {
    setPwRecoveryMode(false);
    setPwRecoveryStep('email');
    setPwRecoveryCode(['', '', '', '']);
    setPwRecoveryToken('');
    setPwRecoveryNew('');
    setPwRecoveryConfirm('');
    setPwRecoveryTimer(0);
    setPwRecoveryExpiresAt(0);
    setPwMsg('');
  };

  const handlePwRecoverySendCode = async () => {
    if (!pwRecoveryEmail.trim()) { setPwMsg('أدخل بريدك الإلكتروني'); return; }
    setPwRecoveryLoading(true);
    setPwMsg('');
    const ok = await requestPasswordResetCode(pwRecoveryEmail.trim());
    setPwRecoveryLoading(false);
    if (!ok) {
      setPwMsg('تعذر إرسال الرمز، حاول مرة أخرى');
      return;
    }
    setPwRecoveryStep('code');
    setPwRecoveryCode(['', '', '', '']);
    setPwRecoveryTimer(40);
    setTimeout(() => pwRecoveryCodeRefs[0].current?.focus(), 100);
  };

  const handlePwRecoveryCodeInput = (idx, val) => {
    if (!/^\d?$/.test(val)) return;
    const next = [...pwRecoveryCode];
    next[idx] = val;
    setPwRecoveryCode(next);
    setPwMsg('');
    if (val && idx < 3) pwRecoveryCodeRefs[idx + 1].current?.focus();
  };

  const handlePwRecoveryVerifyCode = async () => {
    const entered = pwRecoveryCode.join('');
    if (entered.length < 4) { setPwMsg('أدخل الرمز المكوّن من 4 أرقام'); return; }
    setPwRecoveryLoading(true);
    const tok = await verifyPasswordResetCode(pwRecoveryEmail.trim(), entered);
    setPwRecoveryLoading(false);
    if (!tok) {
      setPwMsg('الرمز غير صحيح أو انتهت صلاحيته');
      return;
    }
    setPwRecoveryToken(tok);
    setPwRecoveryStep('reset');
    setPwRecoveryNew('');
    setPwRecoveryConfirm('');
    setPwRecoveryExpiresAt(Date.now() + 2 * 60 * 1000);
    setPwMsg('');
  };

  const handlePwRecoveryReset = async (e) => {
    e?.preventDefault?.();
    if (!pwRecoveryToken) {
      setPwMsg('انتهت الجلسة. أعد إدخال الرمز.');
      setPwRecoveryStep('code');
      return;
    }
    if (pwRecoveryExpiresAt && Date.now() > pwRecoveryExpiresAt) {
      setPwMsg('انتهت صلاحية الرمز. أعد إرسال رمز جديد.');
      setPwRecoveryStep('code');
      setPwRecoveryToken('');
      return;
    }
    if (pwRecoveryNew.length < 8) { setPwMsg('كلمة المرور الجديدة يجب أن تكون 8 أحرف على الأقل'); return; }
    if (pwRecoveryNew !== pwRecoveryConfirm) { setPwMsg('كلمتا المرور غير متطابقتين'); return; }
    setPwRecoveryLoading(true);
    setPwMsg('');
    const result = await resetPassword(pwRecoveryEmail.trim(), pwRecoveryToken, pwRecoveryNew);
    setPwRecoveryLoading(false);
    if (!result?.ok) {
      const msg = result?.message || 'تعذر حفظ كلمة المرور، حاول مرة أخرى';
      setPwMsg(msg);
      if (msg.includes('انتهت') || msg.includes('غير صالح')) {
        setPwRecoveryStep('code');
        setPwRecoveryToken('');
      }
      return;
    }
    setUsers((prev) => prev.map((u) => (
      String(u.id) === String(user.id) ? { ...u, password: pwRecoveryNew } : u
    )));
    cancelPasswordRecovery();
    setPwMsg('✓ تم تغيير كلمة المرور بنجاح');
    setTimeout(() => setPwMsg(''), 3000);
  };

  const saveNewPassword = async () => {
    if (!pwForm.current) { setPwMsg('أدخل كلمة المرور الحالية'); return; }
    if (pwForm.next.length < 8) { setPwMsg('كلمة المرور الجديدة يجب أن تكون 8 أحرف على الأقل'); return; }
    if (pwForm.next !== pwForm.confirm) { setPwMsg('كلمتا المرور الجديدة غير متطابقتين'); return; }
    setPwMsg('');
    try {
      if (getToken()?.token) {
        await employeeApi.changePassword(pwForm.current, pwForm.next);
      } else if (import.meta.env.DEV) {
        const localUser = users.find((u) => String(u.id) === String(user.id));
        if (!localUser || localUser.password !== pwForm.current) {
          startPasswordRecovery();
          return;
        }
      } else {
        setPwMsg('لا يوجد اتصال بالسيرفر. سجّل الدخول من جديد ثم حاول مرة أخرى.');
        return;
      }
      setUsers((prev) => prev.map((u) => (
        String(u.id) === String(user.id) ? { ...u, password: pwForm.next } : u
      )));
      setPwForm({ current: '', next: '', confirm: '' });
      setPwMsg('✓ تم تغيير كلمة المرور بنجاح');
    } catch (err) {
      const msg = extractApiErrorMessage(err, '');
      if (err?.status === 422 && msg.includes('غير صحيحة')) {
        startPasswordRecovery();
        return;
      }
      setPwMsg(msg || 'تعذّر تغيير كلمة المرور، حاول مرة أخرى');
    }
    setTimeout(() => setPwMsg(''), 3000);
  };

  return (
    <div className={`${styles.layout}${sidebarOpen ? ` ${styles.layoutSidebarOpen}` : ''}`} dir="rtl">
      {sidebarOpen && (
        <button
          type="button"
          className={styles.sidebarBackdrop}
          aria-label="إغلاق القائمة"
          onClick={closeMobileSidebar}
        />
      )}
      <aside className={`${styles.sidebar}${sidebarOpen ? ` ${styles.sidebarOpen}` : ''}`}>
        <button
          type="button"
          className={styles.sidebarCloseBtn}
          onClick={closeMobileSidebar}
          aria-label="إغلاق القائمة"
        >
          ✕
        </button>
        <h2 className={styles.sidebarTitle}>لوحة الإدارة</h2>
        <p className={styles.roleBadge}>{ROLE_LABELS[role] || role}</p>
        <nav className={styles.tabs}>
          {tabs.map((tab) => (
            <div key={tab.id}>
              {tab.isSidebarLink ? (
                <button
                  type="button"
                  className={styles.tab}
                  onClick={openGoogleCalendar}
                >
                  <span className={styles.tabInner}>{tab.label} ↗</span>
                </button>
              ) : tab.id === 'seo' ? (
                <>
                  <button
                    type="button"
                    className={`${styles.tab} ${activeTab === tab.id ? styles.tabActive : ''}`}
                    onClick={openSeoHub}
                  >
                    <span className={styles.tabInner}>
                      {tab.label}
                      <span className={styles.tabChevron} aria-hidden>{seoSubmenuOpen && activeTab === 'seo' ? '▾' : '▸'}</span>
                    </span>
                  </button>
                  {seoSubmenuOpen && activeTab === 'seo' && (
                    <div className={styles.sidebarProjectSub}>
                      {systemInterfaces.map((item) => (
                        <button
                          key={item.key}
                          type="button"
                          className={`${styles.sidebarProjectSubItem} ${activeSeoInterface === item.key ? styles.sidebarProjectSubItemActive : ''}`}
                          onClick={() => openSeoInterface(item.key)}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  )}
                </>
              ) : (
              <button
                type="button"
                className={`${styles.tab} ${activeTab === tab.id ? styles.tabActive : ''}`}
                onClick={() => selectTab(tab.id)}
              >
                <span className={styles.tabInner}>
                  {tab.label}
                  {tab.id === 'notifications' && notificationsUnread > 0 && (
                    <span
                      className={styles.tabBadge}
                      title={`${notificationsUnread} جديد`}
                      aria-label={`${notificationsUnread} إشعار لم يُعرض بعد`}
                    >
                      {notificationsUnread > 99 ? '99+' : notificationsUnread}
                    </span>
                  )}
                </span>
              </button>
              )}
              {tab.id === 'projects' && (canAttendance || canCrowdsManage) && (
                <div className={styles.sidebarAttendanceLinks}>
                  {canAttendance && (
                    <button
                      type="button"
                      className={`${styles.tab} ${activeTab === 'attendance' ? styles.tabActive : ''}`}
                      onClick={() => selectTab('attendance')}
                      style={{ width: '100%' }}
                    >
                      <span className={styles.tabInner}>لوحة الحضور</span>
                    </button>
                  )}
                  {canCrowdsManage && (
                    <button
                      type="button"
                      className={`${styles.tab} ${activeTab === 'survey' ? styles.tabActive : ''}`}
                      onClick={() => selectTab('survey')}
                      style={{ width: '100%' }}
                    >
                      <span className={styles.tabInner}>استبيان</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </nav>
        {seesAllSystemNotifications && (
          <Link to="/admin/notifications-report" className={styles.homeLink}>
            سجل إشعارات
          </Link>
        )}
        <button
          type="button"
          className={`${styles.tab} ${activeTab === 'profile' ? styles.tabActive : ''}`}
          onClick={() => selectTab('profile')}
          style={{ width: '100%', marginTop: '0.35rem' }}
        >
          <span className={styles.tabInner}>الملف الشخصي</span>
        </button>
        <Link to="/" className={styles.homeLink}>
          الرئيسية
        </Link>
        <button type="button" className={styles.logoutBtn} onClick={handleLogout}>
          تسجيل الخروج
        </button>
      </aside>

      <div className={styles.contentColumn}>
        <header className={styles.mobileTopBar}>
          <button
            type="button"
            className={styles.menuBtn}
            onClick={() => setSidebarOpen(true)}
            aria-label="فتح القائمة"
            aria-expanded={sidebarOpen}
          >
            <span className={styles.menuBtnIcon} aria-hidden>☰</span>
          </button>
          <span className={styles.mobileTopTitle}>لوحة الإدارة</span>
          <span className={styles.mobileTopRole}>{ROLE_LABELS[role] || role}</span>
        </header>

        <main className={styles.main}>
        {/* يظهر فقط في npm run dev — في build الإنتاج (import.meta.env.PROD) يُزال بالكامل ولا يؤثر على السيرفر */}
        {import.meta.env.DEV && devSessionWithoutApiToken && (
          <div className={styles.devApiBanner} role="status">
            <strong>تنبيه التطوير:</strong> أنت مسجّل دخولاً محلياً بدون JWT من السيرفر. أي حفظ عبر الـ API سيعرض رسالة خطأ —
            شغّل الباكند ثم <strong>سجّل خروج</strong> و<strong>دخول</strong> من جديد بحساب حقيقي ليُخزَّن التوكن في المتصفح.
          </div>
        )}

        {activeTab === 'notifications' && (
          <section className={styles.section}>
            <h3 className={styles.sectionTitle}>الإشعارات</h3>
            <p className={styles.sectionHint}>
              {seesAllSystemNotifications
                ? 'سجل شامل: كل التحديثات في النظام (مشاريع، مهام، تعليقات) مع من نفّذ الفعل والوقت.'
                : 'إشعارات تخصك فقط: ما قمت به أنت، ملفك الشخصي، مشاريعك (الحجوزات) والمهام والمشاريع الداخلية والفعاليات المرتبطة بعملك، التعليقات والمرفقات وحجوزات المنتجات على مهامك، وطلبات الدعم الخاصة بك.'}
            </p>
            {notificationsFeed.error ? (
              <p className={styles.empty} role="alert">
                {notificationsFeed.error}
              </p>
            ) : notificationsFeed.loading && notificationsFeed.items.length === 0 ? (
              <p className={styles.empty}>جاري التحميل…</p>
            ) : notificationsFeed.items.length === 0 ? (
              <p className={styles.empty}>لا توجد إشعارات بعد. السجل يُبنى من نشاط النظام (activity log) بعد تعديل مشاريع أو مهام أو تعليقات.</p>
            ) : (
              <div className={styles.notificationsList}>
                {notificationsFeed.items.map((n) => {
                  const typeLabel = n.category_label_ar || NOTIFICATION_TYPE_LABELS[n.type] || n.type || 'حدث';
                  const eventAr = n.event_label_ar || '';
                  let abs = '';
                  try {
                    if (n.created_at) {
                      abs = new Date(n.created_at).toLocaleString('ar-SA', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      });
                    }
                  } catch (_) {
                    abs = '';
                  }
                  const rel = n.created_at ? formatRelativeTimeAr(n.created_at) : '';
                  const isUnread = !n.is_read;
                  const isOpen = String(openedNotificationId) === String(n.id);
                  const blurStyle = isUnread
                    ? { filter: 'blur(3px)', opacity: 0.55, userSelect: 'none' }
                    : undefined;
                  return (
                    <article
                      key={n.id}
                      className={`${styles.notificationCard} ${isUnread ? styles.notificationCardUnread : ''}`}
                      onClick={() => handleNotificationOpen(n)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(ev) => {
                        if (ev.key === 'Enter' || ev.key === ' ') {
                          ev.preventDefault();
                          handleNotificationOpen(n);
                        }
                      }}
                    >
                      {/* نفس الشكل السابق: كل شيء ظاهر لكن محتوى الرسالة/التفاصيل مغبش حتى الضغط */}
                      <div className={styles.notificationCardTop}>
                        <span className={styles.notificationTypeBadge}>{typeLabel}</span>
                        {eventAr ? (
                          <span className={styles.notificationEventBadge} title="نوع العملية">
                            {eventAr}
                          </span>
                        ) : null}
                        {n.is_audit && seesAllSystemNotifications && (
                          <span className={styles.notificationAuditBadge}>سجل نظام</span>
                        )}
                      </div>
                      <h4 className={styles.notificationTitle}>{n.title}</h4>
                      {n.body ? (
                        <p className={styles.notificationBody} style={blurStyle}>
                          {n.body}
                        </p>
                      ) : null}
                      <div className={styles.notificationReadRow}>
                        <span
                          className={`${styles.notificationReadStatus} ${
                            n.is_read ? styles.notificationReadStatusRead : styles.notificationReadStatusUnread
                          }`}
                        >
                          {n.is_read ? 'تم الاطلاع' : 'لم يتم الاطلاع'}
                        </span>
                        <button
                          type="button"
                          className={styles.notificationHideBtn}
                          disabled={!n.is_read}
                          title={
                            n.is_read
                              ? 'إخفاء الإشعار من القائمة'
                              : 'اطلع على الإشعار أولاً بالنقر على البطاقة'
                          }
                          onClick={(ev) => handleNotificationHide(n, ev)}
                        >
                          حذف من القائمة
                        </button>
                      </div>
                      <dl className={styles.notificationMeta} style={blurStyle}>
                        <div>
                          <dt>من</dt>
                          <dd>{n.actor_name || '—'}</dd>
                        </div>
                        {seesAllSystemNotifications && n.recipient_id && (
                          <div>
                            <dt>المستلم</dt>
                            <dd>{n.recipient_name || `#${n.recipient_id}`}</dd>
                          </div>
                        )}
                        <div>
                          <dt>الوقت</dt>
                          <dd>
                            {abs}
                            {rel ? <span className={styles.notificationRel}> ({rel})</span> : null}
                          </dd>
                        </div>
                      </dl>
                      {n.meta && Object.keys(n.meta).length > 0 && seesAllSystemNotifications && (
                        <details className={styles.notificationDetails} open={isOpen}>
                          <summary>تفاصيل مرتبطة (معرّفات في النظام)</summary>
                          <dl className={styles.notificationMetaExtra} style={blurStyle}>
                            {Object.entries(n.meta)
                              .filter(([, v]) => v !== null && v !== undefined && v !== '')
                              .map(([key, value]) => (
                                <div key={key}>
                                  <dt>{NOTIFICATION_META_LABELS[key] || key}</dt>
                                  <dd>{typeof value === 'object' ? JSON.stringify(value) : String(value)}</dd>
                                </div>
                              ))}
                          </dl>
                        </details>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
            {notificationsFeed.items.length > 0 && notificationsFeed.page < notificationsFeed.lastPage && (
              <div style={{ marginTop: '1rem' }}>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  disabled={notificationsFeed.loading}
                  onClick={() => loadNotificationsPage(notificationsFeed.page + 1)}
                >
                  {notificationsFeed.loading ? 'جاري التحميل…' : 'تحميل المزيد'}
                </button>
              </div>
            )}
          </section>
        )}

        {/* --- المشاريع (قائمة الحجوزات) --- */}
        {activeTab === 'projects' && (hasPermission('bookings.view') || hasPermission('bookings.viewAssigned')) && (
          <section className={styles.section}>
            <h3 className={styles.sectionTitle}>
              {hasPermission('bookings.view') ? 'مشاريع' : 'مشاريعي'}
            </h3>
            {dateFixMsg && (
              <p className={styles.sectionHint} style={{ marginTop: '-0.35rem', color: '#b91c1c' }}>
                {dateFixMsg}
              </p>
            )}
            {!bookingForm && (
              <div className={styles.projectSearchRow}>
                <label className={styles.projectSearchLabel}>
                  <span>بحث في المشاريع</span>
                  <input
                    type="search"
                    className={styles.projectSearchInput}
                    value={projectSearchQuery}
                    onChange={(e) => setProjectSearchQuery(e.target.value)}
                    placeholder="رقم المشروع أو الخدمة"
                  />
                </label>
                <button type="button" className={styles.projectCalendarLinkBtn} onClick={openGoogleCalendar}>
                  Google Calendar ↗
                </button>
              </div>
            )}
            {!bookingForm && hasPermission('bookings.add') && (
              <button type="button" className={styles.addBtn} onClick={addBooking}>+ إضافة مشروع جديد</button>
            )}
            {bookingForm ? (
              <div className={styles.formCard}>
                <h4>
                  {bookingForm.id
                    ? `تعديل المشروع — id: ${bookingForm.id} — ${bookingForm.name || ''}`
                    : 'إضافة مشروع جديد'}
                </h4>
                <label className={styles.field}>
                  <span>الاسم</span>
                  <input type="text" value={bookingForm.name} onChange={(e) => setBookingForm((f) => ({ ...f, name: e.target.value }))} placeholder="الاسم" />
                </label>
                <label className={styles.field}>
                  <span>رقم الجوال / البريد</span>
                  <input type="text" value={bookingForm.mobile || bookingForm.email || ''} onChange={(e) => setBookingForm((f) => ({ ...f, mobile: e.target.value, email: e.target.value }))} placeholder="رقم الجوال أو البريد الإلكتروني" />
                </label>
                <label className={styles.field}>
                  <span>تاريخ البداية</span>
                  {(!bookingForm.id || hasPermission('bookings.edit')) ? (
                    <DateTimeClickWrap className={styles.dateTimeWrap}>
                      <input
                        type="date"
                        value={bookingForm.dateFrom || ''}
                        onChange={(e) => setBookingForm((f) => ({
                          ...f,
                          dateFrom: e.target.value,
                          dateTo: f.dateTo && f.dateTo < e.target.value ? e.target.value : f.dateTo,
                          date: `${e.target.value} إلى ${
                            (f.dateTo && f.dateTo < e.target.value) ? e.target.value : (f.dateTo || e.target.value)
                          }`,
                        }))}
                      />
                    </DateTimeClickWrap>
                  ) : (
                    <input type="text" value={bookingForm.dateFrom || '—'} readOnly className={styles.inputReadOnly} />
                  )}
                </label>
                <label className={styles.field}>
                  <span>تاريخ النهاية</span>
                  {(!bookingForm.id || hasPermission('bookings.edit')) ? (
                    <DateTimeClickWrap className={styles.dateTimeWrap}>
                      <input
                        type="date"
                        value={bookingForm.dateTo || ''}
                        min={bookingForm.dateFrom || ''}
                        onChange={(e) => {
                          const v = e.target.value;
                          if (bookingForm?.dateFrom && v && v < bookingForm.dateFrom) {
                            flashDateFixMsg('تنبيه: تاريخ النهاية لا يمكن أن يكون قبل تاريخ البداية. تم ضبطه تلقائياً.');
                          }
                          setBookingForm((f) => {
                            const minV = f.dateFrom || '';
                            const fixed = minV && v && v < minV ? minV : v;
                            return {
                              ...f,
                              dateTo: fixed,
                              date: `${f.dateFrom || fixed} إلى ${fixed}`,
                            };
                          });
                        }}
                      />
                    </DateTimeClickWrap>
                  ) : (
                    <input type="text" value={bookingForm.dateTo || '—'} readOnly className={styles.inputReadOnly} />
                  )}
                </label>
                <label className={styles.field}>
                  <span>الوقت</span>
                  {(!bookingForm.id || hasPermission('bookings.edit')) ? (
                    <DateTimeClickWrap className={styles.dateTimeWrap}>
                      <input
                        type="time"
                        value={bookingForm.time || ''}
                        onChange={(e) => setBookingForm((f) => ({ ...f, time: e.target.value }))}
                      />
                    </DateTimeClickWrap>
                  ) : (
                    <input type="text" value={bookingForm.time || '—'} readOnly className={styles.inputReadOnly} />
                  )}
                </label>
                <label className={styles.field}>
                  <span>الخدمة</span>
                  <input type="text" value={bookingForm.subject} onChange={(e) => setBookingForm((f) => ({ ...f, subject: e.target.value }))} placeholder="الخدمة" />
                </label>
                <label className={styles.field}>
                  <span>الحالة</span>
                  {hasPermission('bookings.changeStatus') ? (
                    <select className={styles.select} value={bookingForm.status} onChange={(e) => setBookingForm((f) => ({ ...f, status: e.target.value }))}>
                      {STATUS_OPTIONS_BOOKING.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  ) : (
                    <input
                      type="text"
                      readOnly
                      className={styles.inputReadOnly}
                      value={STATUS_OPTIONS_BOOKING.find((o) => o.value === bookingForm.status)?.label || bookingForm.status || '—'}
                    />
                  )}
                </label>
                <label className={styles.field}>
                  <span>احتياجات العميل</span>
                  <textarea
                    value={bookingForm.message || ''}
                    onChange={(e) => setBookingForm((f) => ({ ...f, message: e.target.value }))}
                    placeholder="احتياجات العميل (اختياري)"
                    rows={3}
                    style={{ width: '100%', fontFamily: 'inherit', fontSize: '0.95rem', padding: '0.65rem 1rem', border: '1px solid var(--border-light)', borderRadius: 'var(--radius)', resize: 'none', boxSizing: 'border-box' }}
                  />
                </label>
                <div className={styles.formActions}>
                  <button
                    type="button"
                    className={styles.submitBtn}
                    onClick={saveBooking}
                    disabled={bookingSaveLoading}
                  >
                    {bookingSaveLoading ? 'جاري الحفظ…' : 'حفظ'}
                  </button>
                  <button type="button" className={styles.secondaryBtn} onClick={cancelBookingForm}>إلغاء</button>
                </div>
              </div>
            ) : taskForm ? (
              <div className={styles.formCard} style={{ maxWidth: '100%' }}>
                <h4>{taskForm.id ? 'تعديل المهمة' : 'إضافة مهمة'}</h4>
                <div className={styles.formRow}>
                  <label className={styles.field}>
                    <span>اسم المهمة</span>
                    <input
                      type="text"
                      value={taskForm.name}
                      onChange={(e) => setTaskForm((f) => ({ ...f, name: e.target.value }))}
                      placeholder="اسم المهمة"
                    />
                  </label>
                  <label className={styles.field}>
                    <span>الأقسام (اختيار متعدد)</span>
                    <div style={{ border: '1px solid var(--border-light)', borderRadius: 'var(--radius)', padding: '0.75rem 0.85rem', background: 'var(--bg-white)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '0.6rem' }}>
                        <div style={{ fontSize: '0.9rem' }}>
                          المحدد: <b>{Array.isArray(taskForm.departmentIds) ? taskForm.departmentIds.length : 0}</b>
                        </div>
                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                          <button
                            type="button"
                            className={styles.secondaryBtn}
                            style={{ padding: '0.3rem 0.6rem' }}
                            onClick={() => setTaskForm((f) => ({ ...f, departmentIds: (departments || []).map((d) => String(d.id)), departmentId: '' }))}
                          >
                            تحديد الكل
                          </button>
                          <button
                            type="button"
                            className={styles.secondaryBtn}
                            style={{ padding: '0.3rem 0.6rem' }}
                            onClick={() => setTaskForm((f) => ({ ...f, departmentIds: [], departmentId: '' }))}
                          >
                            مسح
                          </button>
                        </div>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.35rem 0.75rem', maxHeight: 160, overflow: 'auto' }}>
                        {(departments || []).map((d) => {
                          const isSelected = Array.isArray(taskForm.departmentIds) && taskForm.departmentIds.includes(String(d.id));
                          return (
                            <label key={d.id} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  setTaskForm((f) => {
                                    const prev = Array.isArray(f.departmentIds) ? f.departmentIds : [];
                                    const id = String(d.id);
                                    const next = checked ? Array.from(new Set([...prev, id])) : prev.filter((x) => x !== id);
                                    return { ...f, departmentIds: next, departmentId: '' };
                                  });
                                }}
                              />
                              <span>{d.name}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  </label>
                </div>
                <label className={styles.field}>
                  <span>توكيل المهمة للموظفين</span>
                  <div style={{ position: 'relative', maxWidth: '100%' }}>
                    {/* صندوق يشبه select للحالة */}
                    <button
                      type="button"
                      onClick={() => setTaskEmployeeDropdownOpen((v) => !v)}
                      style={{
                        width: '100%',
                        textAlign: 'right',
                        padding: '0.55rem 0.85rem',
                        borderRadius: '999px',
                        border: '1px solid var(--border-light)',
                        background: 'white',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.5rem',
                        cursor: 'pointer',
                      }}
                    >
                      <span style={{ color: taskForm.assignedEmployeeIds?.length ? 'inherit' : 'var(--text-light)' }}>
                        {Array.isArray(taskForm.assignedEmployeeIds) && taskForm.assignedEmployeeIds.length
                          ? `محدد ${taskForm.assignedEmployeeIds.length} موظف`
                          : 'اختر موظفين للمهمة'}
                      </span>
                      <span style={{ transform: taskEmployeeDropdownOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }}>▾</span>
                    </button>
                    {(taskEmployeeConflictInfo.selectedConflicts.length > 0 || taskEmployeeClickHint) && (
                      <div
                        role="alert"
                        className={styles.taskEmployeeAlert}
                        style={{ marginTop: '0.5rem', width: '100%', boxSizing: 'border-box' }}
                      >
                        {taskEmployeeConflictInfo.selectedConflicts.length > 0 && (
                          <div>
                            <strong>تنبيه:</strong> موظفون محددون غير متاحين (مهام أخرى أو التقويم) — عدّل التاريخ أو الوقت، أو أزل التعيين:
                            <ul style={{ margin: '0.35rem 0 0 1rem', padding: 0 }}>
                              {taskEmployeeConflictInfo.selectedConflicts.map((c) => (
                                <li key={c.id}>
                                  <span style={{ fontWeight: 600 }}>{c.name}</span>
                                  {c.message ? ` — ${c.message}` : ''}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                        {taskEmployeeClickHint && (
                          <p style={{ margin: taskEmployeeConflictInfo.selectedConflicts.length ? '0.5rem 0 0' : 0 }}>
                            {taskEmployeeClickHint}
                          </p>
                        )}
                      </div>
                    )}
                    {taskEmployeeDropdownOpen && (
                      <div
                        style={{
                          position: 'absolute',
                          top: 'calc(100% + 4px)',
                          insetInlineStart: 0,
                          zIndex: 20,
                          width: '100%',
                          maxHeight: 260,
                          borderRadius: 'var(--radius)',
                          border: '1px solid var(--border-light)',
                          background: 'white',
                          boxShadow: '0 8px 18px rgba(15,23,42,0.12)',
                          padding: '0.6rem 0.7rem',
                          boxSizing: 'border-box',
                        }}
                      >
                        <div style={{ marginBottom: '0.5rem', fontSize: '0.85rem', display: 'flex', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
                          <span style={{ color: 'var(--text-light)' }}>
                            {(Array.isArray(taskForm.departmentIds) && taskForm.departmentIds.length)
                              ? `أقسام محددة: ${taskForm.departmentIds.length}`
                              : 'كل الأقسام'}
                          </span>
                          <span>
                            المحدد: <b>{Array.isArray(taskForm.assignedEmployeeIds) ? taskForm.assignedEmployeeIds.length : 0}</b>
                          </span>
                        </div>
                        <div style={{ display: 'flex', gap: '0.4rem', marginBottom: '0.5rem', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className={styles.secondaryBtn}
                            style={{ padding: '0.2rem 0.55rem', borderRadius: '999px', fontSize: '0.8rem' }}
                            onClick={() => {
                              const q = (taskEmployeeSearch || '').trim().toLowerCase();
                              const excludeId = taskForm.id && /^\d+$/.test(String(taskForm.id)) ? taskForm.id : null;
                              const visible = (users || [])
                                .filter(isAssignableByCurrentRole)
                                .filter((u) => {
                                  if (!q) return true;
                                  return (
                                    (u.name && String(u.name).toLowerCase().includes(q)) ||
                                    (u.email && String(u.email).toLowerCase().includes(q))
                                  );
                                })
                                .filter((u) => {
                                  const sid = String(u.id);
                                  const r = String(u.role || '').toLowerCase();
                                  const requiresSchedule = r !== 'super_admin';
                                  const sim = {
                                    ...taskForm,
                                    assignedEmployeeIds: [...(taskForm.assignedEmployeeIds || []), sid],
                                    employeeSchedules: {
                                      ...(taskForm.employeeSchedules || {}),
                                      ...(requiresSchedule ? { [sid]: defaultEmployeeScheduleRow(taskForm) } : {}),
                                    },
                                  };
                                  return isEmployeeAvailableForWindow(
                                    sid,
                                    proposedForEmployeeFromTaskForm(sim, sid),
                                    tasks,
                                    excludeId,
                                    taskAvailabilityOptions
                                  ).ok;
                                })
                                .map((u) => String(u.id));
                              setTaskForm((f) => {
                                const prev = Array.isArray(f.assignedEmployeeIds) ? f.assignedEmployeeIds : [];
                                const next = Array.from(new Set([...prev, ...visible]));
                                const sched = { ...(f.employeeSchedules || {}) };
                                visible.forEach((vid) => {
                                  const u = (users || []).find((x) => String(x.id) === String(vid));
                                  const r = String(u?.role || '').toLowerCase();
                                  const requiresSchedule = r !== 'super_admin';
                                  if (!requiresSchedule) return;
                                  if (!sched[vid]) sched[vid] = defaultEmployeeScheduleRow(f);
                                });
                                return { ...f, assignedEmployeeIds: next, assignedEmployeeId: next[0] || null, employeeSchedules: sched };
                              });
                            }}
                          >
                            تحديد الكل (النتائج)
                          </button>
                          <button
                            type="button"
                            className={styles.secondaryBtn}
                            style={{ padding: '0.2rem 0.55rem', borderRadius: '999px', fontSize: '0.8rem' }}
                            onClick={() =>
                              setTaskForm((f) => ({
                                ...f,
                                assignedEmployeeIds: [],
                                assignedEmployeeId: null,
                                employeeSchedules: {},
                              }))
                            }
                          >
                            مسح التحديد
                          </button>
                        </div>
                        <input
                          type="text"
                          placeholder="بحث باسم / بريد الموظف"
                          value={taskEmployeeSearch}
                          onChange={(e) => setTaskEmployeeSearch(e.target.value)}
                          style={{
                            width: '100%',
                            padding: '0.3rem 0.65rem',
                            borderRadius: '999px',
                            border: '1px solid var(--border-light)',
                            fontSize: '0.85rem',
                          marginBottom: '0.5rem',
                          boxSizing: 'border-box',
                          }}
                        />
                        <div
                          style={{
                            maxHeight: 220,
                            overflowY: 'auto',
                            display: 'grid',
                            gridTemplateColumns: 'repeat(4, 1fr)',
                            gap: '0.5rem',
                          }}
                        >
                          {(users || [])
                            .filter(isAssignableByCurrentRole)
                            .filter((u) => {
                              if (!taskEmployeeSearch?.trim()) return true;
                              const q = taskEmployeeSearch.trim().toLowerCase();
                              return (
                                (u.name && String(u.name).toLowerCase().includes(q)) ||
                                (u.email && String(u.email).toLowerCase().includes(q))
                              );
                            })
                            .map((u) => {
                              const isSelected = Array.isArray(taskForm.assignedEmployeeIds) && taskForm.assignedEmployeeIds.includes(String(u.id));
                              const rWin = isEmployeeAvailableForWindow(
                                String(u.id),
                                proposedForEmployeeFromTaskForm(taskForm, u.id),
                                tasks,
                                taskForm.id && /^\d+$/.test(String(taskForm.id)) ? taskForm.id : null,
                                taskAvailabilityOptions
                              );
                              const calBusy = taskCalendarAvail[String(u.id)] === false;
                              const avail = {
                                ok: rWin.ok && !calBusy,
                                message: calBusy ? 'غير متاح حسب التقويم' : rWin.message,
                              };
                              const blockSelect = !avail.ok && !isSelected;
                              const selectedButConflict = isSelected && !avail.ok;
                              return (
                                <label
                                  key={u.id}
                                  className={`${blockSelect ? styles.taskEmployeeRowBlocked : ''} ${selectedButConflict ? styles.taskEmployeeRowConflict : ''}`}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '0.35rem',
                                    padding: '0.35rem 0.5rem',
                                    opacity: 1,
                                    borderRadius: 6,
                                    border: '1px solid var(--border-light, #e2e8f0)',
                                    cursor: blockSelect ? 'not-allowed' : 'pointer',
                                    minWidth: 0,
                                  }}
                                  onClick={(e) => {
                                    if (blockSelect) {
                                      e.preventDefault();
                                      setTaskEmployeeClickHint(
                                        avail.message || 'هذا الموظف غير متاح في الفترة المحددة (تعارض مع مهمة أخرى).'
                                      );
                                    }
                                  }}
                                >
                                  <input
                                    type="checkbox"
                                    disabled={blockSelect}
                                    checked={isSelected}
                                    onChange={(e) => {
                                      const checked = e.target.checked;
                                      setTaskForm((f) => {
                                        const prev = Array.isArray(f.assignedEmployeeIds) ? f.assignedEmployeeIds : [];
                                        const id = String(u.id);
                                        const next = checked ? Array.from(new Set([...prev, id])) : prev.filter((x) => x !== id);
                                        const sched = { ...(f.employeeSchedules || {}) };
                                        if (checked) {
                                          const r = String(u.role || '').toLowerCase();
                                          const requiresSchedule = r !== 'super_admin';
                                          if (requiresSchedule && !sched[id]) sched[id] = defaultEmployeeScheduleRow(f);
                                        } else {
                                          delete sched[id];
                                        }
                                        return {
                                          ...f,
                                          assignedEmployeeIds: next,
                                          assignedEmployeeId: next[0] || null,
                                          employeeSchedules: sched,
                                        };
                                      });
                                    }}
                                  />
                                  <span
                                    style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                                    title={avail.message || u.name || u.email}
                                  >
                                    {u.name || u.email || `#${u.id}`}
                                  </span>
                                  {!avail.ok && (
                                    <span style={{ fontSize: '0.65rem', color: '#b91c1c', flexShrink: 0 }} title={avail.message || ''}>
                                      غير متاح
                                    </span>
                                  )}
                                  <span style={{ fontSize: '0.7rem', color: 'var(--text-light, #64748b)', flexShrink: 0 }}>
                                    ({roleName(u.role) || '—'})
                                  </span>
                                </label>
                              );
                            })}
                        </div>
                      </div>
                    )}
                  </div>
                </label>
                {Array.isArray(taskForm.assignedEmployeeIds) &&
                  taskForm.assignedEmployeeIds.filter((eid) => {
                    const u = (users || []).find((x) => String(x.id) === String(eid));
                    const r = String(u?.role || '').toLowerCase();
                    return r !== 'super_admin';
                  }).length > 0 && (
                  <div className={styles.taskPerEmployeeScheduleWrap}>
                    <span className={styles.taskPerEmployeeScheduleTitle}>
                      التواريخ والأوقات لكل موظف{' '}
                      <span style={{ fontWeight: 400, fontSize: '0.85rem', color: 'var(--text-secondary, #64748b)' }}>
                        (مطلوب: من/إلى تاريخ ومن/إلى وقت — باستثناء مدير عام فقط)
                      </span>
                    </span>
                    <div className={styles.tableWrap} style={{ overflowX: 'auto' }}>
                      <table className={styles.table}>
                        <thead>
                          <tr>
                            <th>الموظف</th>
                            <th>من تاريخ</th>
                            <th>إلى تاريخ</th>
                            <th>من وقت</th>
                            <th>إلى وقت</th>
                          </tr>
                        </thead>
                        <tbody>
                          {taskForm.assignedEmployeeIds
                            .filter((eid) => {
                              const u = (users || []).find((x) => String(x.id) === String(eid));
                              const r = String(u?.role || '').toLowerCase();
                              return r !== 'super_admin';
                            })
                            .map((eid) => {
                            const u = (users || []).find((x) => String(x.id) === String(eid));
                            const row =
                              taskForm.employeeSchedules?.[String(eid)] || defaultEmployeeScheduleRow(taskForm);
                            const canEditDates = taskForm.bookingId == null || hasPermission('bookings.editTaskDate');
                            return (
                              <tr key={String(eid)}>
                                <td>{u?.name || u?.email || eid}</td>
                                <td>
                                  {canEditDates ? (
                                    <DateTimeClickWrap className={styles.dateTimeWrap}>
                                      <input
                                        type="date"
                                        value={toDateOnly(row.startDate) || ''}
                                        onChange={(e) =>
                                          setTaskForm((f) => ({
                                            ...f,
                                            employeeSchedules: {
                                              ...(f.employeeSchedules || {}),
                                              [String(eid)]: {
                                                ...(f.employeeSchedules?.[String(eid)] || defaultEmployeeScheduleRow(f)),
                                                startDate: e.target.value,
                                                endDate:
                                                  (f.employeeSchedules?.[String(eid)] || defaultEmployeeScheduleRow(f))?.endDate &&
                                                  String((f.employeeSchedules?.[String(eid)] || defaultEmployeeScheduleRow(f)).endDate) < e.target.value
                                                    ? e.target.value
                                                    : (f.employeeSchedules?.[String(eid)] || defaultEmployeeScheduleRow(f))?.endDate,
                                              },
                                            },
                                          }))
                                        }
                                      />
                                    </DateTimeClickWrap>
                                  ) : (
                                    <span>{row.startDate || '–'}</span>
                                  )}
                                </td>
                                <td>
                                  {canEditDates ? (
                                    <DateTimeClickWrap className={styles.dateTimeWrap}>
                                      <input
                                        type="date"
                                        value={toDateOnly(row.endDate) || ''}
                                        min={toDateOnly(row.startDate) || undefined}
                                        onChange={(e) => {
                                          const v = e.target.value;
                                          const minV = toDateOnly(row.startDate) || '';
                                          if (minV && v && v < minV) {
                                            flashDateFixMsg('تنبيه: تاريخ النهاية لا يمكن أن يكون قبل تاريخ البداية. تم ضبطه تلقائياً.');
                                          }
                                          setTaskForm((f) => ({
                                            ...f,
                                            employeeSchedules: {
                                              ...(f.employeeSchedules || {}),
                                              [String(eid)]: {
                                                ...(f.employeeSchedules?.[String(eid)] || defaultEmployeeScheduleRow(f)),
                                                endDate: minV && v && v < minV ? minV : v,
                                              },
                                            },
                                          }));
                                        }}
                                      />
                                    </DateTimeClickWrap>
                                  ) : (
                                    <span>{row.endDate || '–'}</span>
                                  )}
                                </td>
                                <td>
                                  {canEditDates ? (
                                    <DateTimeClickWrap className={styles.dateTimeWrap}>
                                      <input
                                        type="time"
                                        value={row.time || ''}
                                        onChange={(e) =>
                                          setTaskForm((f) => ({
                                            ...f,
                                            employeeSchedules: {
                                              ...(f.employeeSchedules || {}),
                                              [String(eid)]: {
                                                ...(f.employeeSchedules?.[String(eid)] || defaultEmployeeScheduleRow(f)),
                                                time: e.target.value,
                                              },
                                            },
                                          }))
                                        }
                                      />
                                    </DateTimeClickWrap>
                                  ) : (
                                    <span>{row.time || '–'}</span>
                                  )}
                                </td>
                                <td>
                                  {canEditDates ? (
                                    <DateTimeClickWrap className={styles.dateTimeWrap}>
                                      <input
                                        type="time"
                                        value={row.timeEnd || ''}
                                        onChange={(e) =>
                                          setTaskForm((f) => ({
                                            ...f,
                                            employeeSchedules: {
                                              ...(f.employeeSchedules || {}),
                                              [String(eid)]: {
                                                ...(f.employeeSchedules?.[String(eid)] || defaultEmployeeScheduleRow(f)),
                                                timeEnd: e.target.value,
                                              },
                                            },
                                          }))
                                        }
                                      />
                                    </DateTimeClickWrap>
                                  ) : (
                                    <span>{row.timeEnd || '–'}</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
                <label className={styles.field}>
                  <span>الوصف</span>
                  <textarea
                    value={taskForm.description || ''}
                    onChange={(e) => setTaskForm((f) => ({ ...f, description: e.target.value }))}
                    placeholder="وصف المهمة"
                    rows={2}
                  />
                </label>
                {(!Array.isArray(taskForm.assignedEmployeeIds) || taskForm.assignedEmployeeIds.length === 0) && (
                  <p className={styles.sectionHint} style={{ margin: '0 0 0.5rem' }}>
                    عند عدم اختيار موظفين: التواريخ وأوقات البداية/النهاية في الصف التالي مطلوبة.
                  </p>
                )}
                <div className={styles.formRow}>
                  {(!Array.isArray(taskForm.assignedEmployeeIds) || taskForm.assignedEmployeeIds.length === 0) && (
                    <>
                  <label className={styles.field}>
                    <span>تاريخ البداية</span>
                    {taskForm.bookingId != null && !hasPermission('bookings.editTaskDate') ? (
                      <input type="text" value={taskForm.startDate || '–'} readOnly className={styles.inputReadOnly} />
                    ) : (
                      <DateTimeClickWrap className={styles.dateTimeWrap}>
                        <input
                          type="date"
                          value={toDateOnly(taskForm.startDate) || ''}
                          onChange={(e) =>
                            setTaskForm((f) => ({
                              ...f,
                              startDate: e.target.value,
                              endDate: f.endDate && String(f.endDate) < e.target.value ? e.target.value : f.endDate,
                            }))
                          }
                        />
                      </DateTimeClickWrap>
                    )}
                  </label>
                  <label className={styles.field}>
                    <span>تاريخ النهاية</span>
                    {taskForm.bookingId != null && !hasPermission('bookings.editTaskDate') ? (
                      <input type="text" value={taskForm.endDate || '–'} readOnly className={styles.inputReadOnly} />
                    ) : (
                      <DateTimeClickWrap className={styles.dateTimeWrap}>
                        <input
                          type="date"
                          value={toDateOnly(taskForm.endDate) || ''}
                          min={toDateOnly(taskForm.startDate) || undefined}
                          onChange={(e) =>
                            setTaskForm((f) => {
                              const v = e.target.value;
                              const minV = toDateOnly(f.startDate) || '';
                              if (minV && v && v < minV) {
                                flashDateFixMsg('تنبيه: تاريخ النهاية لا يمكن أن يكون قبل تاريخ البداية. تم ضبطه تلقائياً.');
                              }
                              return { ...f, endDate: minV && v && v < minV ? minV : v };
                            })
                          }
                        />
                      </DateTimeClickWrap>
                    )}
                  </label>
                  <label className={styles.field}>
                    <span>وقت البداية</span>
                    {taskForm.bookingId != null && !hasPermission('bookings.editTaskDate') ? (
                      <input type="text" value={taskForm.time || '–'} readOnly className={styles.inputReadOnly} />
                    ) : (
                      <DateTimeClickWrap className={styles.dateTimeWrap}>
                        <input
                          type="time"
                          value={taskForm.time || ''}
                          onChange={(e) => setTaskForm((f) => ({ ...f, time: e.target.value }))}
                        />
                      </DateTimeClickWrap>
                    )}
                  </label>
                  <label className={styles.field}>
                    <span>وقت النهاية</span>
                    {taskForm.bookingId != null && !hasPermission('bookings.editTaskDate') ? (
                      <input type="text" value={taskForm.timeEnd || '–'} readOnly className={styles.inputReadOnly} />
                    ) : (
                      <DateTimeClickWrap className={styles.dateTimeWrap}>
                        <input
                          type="time"
                          value={taskForm.timeEnd || ''}
                          onChange={(e) => setTaskForm((f) => ({ ...f, timeEnd: e.target.value }))}
                        />
                      </DateTimeClickWrap>
                    )}
                  </label>
                    </>
                  )}
                  <label className={styles.field}>
                    <span>الحالة</span>
                    {hasPermission('tasks.changeStatus') ? (
                      <select
                        className={styles.select}
                        value={taskForm.status}
                        onChange={(e) => setTaskForm((f) => ({ ...f, status: e.target.value }))}
                      >
                        {Object.entries(TASK_STATUS_LABELS).map(([val, label]) => (
                          <option key={val} value={val}>{label}</option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        readOnly
                        className={styles.inputReadOnly}
                        value={TASK_STATUS_LABELS[taskForm.status] || taskForm.status || '—'}
                      />
                    )}
                  </label>
                </div>
                <div className={styles.formActions}>
                  <button
                    type="button"
                    className={styles.submitBtn}
                    onClick={saveTask}
                    disabled={taskSaveLoading || taskEmployeeConflictInfo.selectedConflicts.length > 0}
                    title={
                      taskEmployeeConflictInfo.selectedConflicts.length > 0
                        ? 'أزل الموظفين غير المتاحين أو عدّل الفترة قبل الحفظ'
                        : undefined
                    }
                  >
                    {taskSaveLoading ? 'جاري الحفظ…' : 'حفظ'}
                  </button>
                  <button type="button" className={styles.secondaryBtn} onClick={cancelTaskForm} disabled={taskSaveLoading}>إلغاء</button>
                </div>
              </div>
            ) : (
              <>
                <div className={styles.tableWrap}>
                      <table className={styles.table}>
                        <thead>
                          <tr>
                            <th>id</th>
                            <th>الاسم</th>
                            <th>رقم الجوال / البريد</th>
                            <th>التاريخ</th>
                            <th>الوقت</th>
                            <th>الخدمة</th>
                            <th className={styles.tableStatusCol}>الحالة</th>
                            <th>آخر التحديثات</th>
                            {(hasPermission('bookings.edit') || hasPermission('bookings.delete')) && <th>إجراءات</th>}
                          </tr>
                        </thead>
                        <tbody>
                          {displayedBookings.map((b, index) => (
                            <tr
                              key={b.id}
                              className={selectedBookingId == b.id ? styles.taskRowSelected : styles.taskRow}
                              onClick={() => setSelectedBookingId(selectedBookingId == b.id ? null : b.id)}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => e.key === 'Enter' && setSelectedBookingId(selectedBookingId == b.id ? null : b.id)}
                            >
                              <td title={`تسلسل القائمة: ${index + 1}`}>{b.id}</td>
                              <td>{b.name}</td>
                              <td>{b.mobile || b.email || '–'}</td>
                              <td>{b.date}</td>
                              <td>{b.time || '–'}</td>
                              <td>{b.subject}</td>
                              <td className={styles.tableStatusCol} onClick={(e) => e.stopPropagation()}>
                                <span className={bookingStatusBadgeClass(b.status, styles)} title="تُحدَّث الحالة من تفاصيل المشروع أو من جدول المهام عبر تعديل المهمة">
                                  {getBookingStatusLabel(b.status, STATUS_OPTIONS_BOOKING)}
                                </span>
                              </td>
                              <td
                                onClick={(e) => e.stopPropagation()}
                                className={styles.bookingLastUpdatesCell}
                                title={bookingLastUpdatesById.get(String(b.id)) || ''}
                              >
                                {bookingLastUpdatesById.get(String(b.id)) ?? '—'}
                              </td>
                              {(hasPermission('bookings.edit') || hasPermission('bookings.delete')) && (
                                <td onClick={(e) => e.stopPropagation()}>
                                  {hasPermission('bookings.edit') && <button type="button" className={styles.secondaryBtn} onClick={() => editBooking(b)}>تعديل</button>}
                                  {hasPermission('bookings.delete') && <button type="button" className={styles.dangerBtn} onClick={() => deleteBooking(b.id)}>حذف</button>}
                                </td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {filteredBookings.length === 0 && (
                      <p className={styles.empty}>
                        {visibleBookings.length === 0
                          ? (seesOnlyAssignedBookings ? 'لا توجد حجوزات معينة لك.' : 'لا توجد حجوزات.')
                          : 'لا توجد نتائج تطابق البحث.'}
                      </p>
                    )}

                {/* عند النقر على المشروع: تفاصيل المشروع ثم جدول إدارة المهام ثم جدول المنتجات وحجز الموارد */}
                {selectedBooking && (
                  <div className={styles.taskDetailPanel} ref={bookingDetailsRef}>
                    <h4 className={styles.detailPanelMainTitle}>{selectedBooking.name}</h4>
                    <div className={styles.bookingInfoGrid}>
                      <div className={styles.bookingInfoItem}><span className={styles.bookingInfoLabel}>id</span><span>{selectedBooking.id}</span></div>
                      <div className={styles.bookingInfoItem}><span className={styles.bookingInfoLabel}>الاسم</span><span>{selectedBooking.name}</span></div>
                      <div className={styles.bookingInfoItem}><span className={styles.bookingInfoLabel}>رقم الجوال</span><span>{selectedBooking.mobile || selectedBooking.email || '–'}</span></div>
                      <div className={styles.bookingInfoItem}><span className={styles.bookingInfoLabel}>التاريخ</span><span>{selectedBooking.date}</span></div>
                      <div className={styles.bookingInfoItem}><span className={styles.bookingInfoLabel}>الوقت</span><span>{selectedBooking.time || '–'}</span></div>
                      <div className={styles.bookingInfoItem}><span className={styles.bookingInfoLabel}>الخدمة</span><span>{selectedBooking.subject}</span></div>
                      <div className={styles.bookingInfoItemFull}>
                        <span className={styles.bookingInfoLabel}>احتياجات العميل</span>
                        <span style={{ whiteSpace: 'pre-wrap' }}>{selectedBooking.message || '–'}</span>
                      </div>
                      <div className={styles.bookingInfoItem}>
                        <span className={styles.bookingInfoLabel}>الحالة</span>
                        <span className={styles.bookingStatusDetailRow}>
                          {hasPermission('bookings.changeStatus') ? (
                            <select
                              className={styles.select}
                              value={STATUS_OPTIONS_BOOKING.some((o) => o.value === selectedBooking.status) ? selectedBooking.status : 'pending'}
                              onChange={(e) => updateBookingStatus(selectedBooking.id, e.target.value)}
                              aria-label="تغيير حالة المشروع"
                            >
                              {STATUS_OPTIONS_BOOKING.map((o) => (
                                <option key={o.value} value={o.value}>{o.label}</option>
                              ))}
                              {!STATUS_OPTIONS_BOOKING.some((o) => o.value === selectedBooking.status) && selectedBooking.status ? (
                                <option value={selectedBooking.status}>{selectedBooking.status}</option>
                              ) : null}
                            </select>
                          ) : (
                            <span className={bookingStatusBadgeClass(selectedBooking.status, styles)}>{getBookingStatusLabel(selectedBooking.status, STATUS_OPTIONS_BOOKING)}</span>
                          )}
                        </span>
                      </div>
                      {!showProjectCommentsLogPanel && (
                        <div className={styles.bookingInfoItemFull}>
                          <span className={styles.bookingInfoLabel}>آخر التحديثات</span>
                          <span className={styles.bookingLastUpdatesDetail}>
                            {bookingLastUpdatesById.get(String(selectedBooking.id)) ??
                              deriveBookingLastUpdates({
                                booking: selectedBooking,
                                tasks,
                                resources,
                                productSelections,
                                taskComments,
                                supportRequests,
                                users,
                                userName: (id) => (users || []).find((u) => String(u.id) === String(id))?.name || id,
                              })}
                          </span>
                        </div>
                      )}
                    </div>
                    {(hasPermission('bookings.edit') || hasPermission('bookings.delete')) && (
                      <div className={styles.formActions} style={{ marginTop: '0.75rem', marginBottom: '1.5rem' }}>
                        {hasPermission('bookings.edit') && <button type="button" className={styles.secondaryBtn} onClick={() => editBooking(selectedBooking)}>تعديل المشروع</button>}
                        {hasPermission('bookings.delete') && <button type="button" className={styles.dangerBtn} onClick={() => { deleteBooking(selectedBooking.id); setSelectedBookingId(null); }}>حذف المشروع</button>}
                        {hasPermission('crowds.manage') && (
                          <button type="button" className={styles.secondaryBtn} onClick={() => setCrowdsBookingId(selectedBooking.id)}>
                            إضافة حشود
                          </button>
                        )}
                      </div>
                    )}

                    <div className={styles.detailBlock}>
                    <h5 className={styles.subSectionTitle}>١. جدول إدارة المهام</h5>
                    {linkedTask ? (
                      <>
                        <div className={styles.tableWrap}>
                          <table className={styles.table}>
                            <thead>
                              <tr>
                                <th>اسم المهمة</th>
                                <th>الوصف</th>
                                <th>القسم</th>
                                <th>الموظف المعين</th>
                                <th>تاريخ البدء</th>
                                <th>تاريخ الانتهاء</th>
                                <th>الوقت</th>
                                {(hasPermission('tasks.edit') || hasPermission('tasks.delete')) && <th>إجراءات</th>}
                              </tr>
                            </thead>
                            <tbody>
                              <tr>
                                <td>{linkedTask.name}</td>
                                <td>{(linkedTask.description || '–').slice(0, 60)}{(linkedTask.description || '').length > 60 ? '…' : ''}</td>
                                <td>{deptName(linkedTask.departmentId)}</td>
                                <td>{userName(linkedTask.assignedEmployeeId)}</td>
                                <td>{linkedTask.startDate || '–'}</td>
                                <td>{linkedTask.endDate || '–'}</td>
                                <td>{linkedTask.time || '–'}</td>
                                {(hasPermission('tasks.edit') || hasPermission('tasks.delete')) && (
                                  <td>
                                    {hasPermission('tasks.edit') && <button type="button" className={styles.secondaryBtn} onClick={() => editTask(linkedTask)}>تعديل</button>}
                                    {hasPermission('tasks.delete') && <button type="button" className={styles.dangerBtn} onClick={() => deleteTask(linkedTask.id)}>حذف</button>}
                                  </td>
                                )}
                              </tr>
                            </tbody>
                          </table>
                        </div>
                      </>
                    ) : hasPermission('tasks.add') ? (
                      <button type="button" className={styles.addBtn} onClick={() => addTask(selectedBookingId)}>إضافة مهمة لهذا المشروع</button>
                    ) : (
                      <p className={styles.empty}>لا توجد مهمة مرتبطة بهذا المشروع بعد.</p>
                    )}
                    </div>

                    <div className={styles.detailBlock}>
                    {linkedTask ? (
                      <>
                        {hasPermission('resources.viewTable') && (
                        <>
                        <h5 className={styles.subSectionTitle}>٢. جدول المنتجات وحجز الموارد</h5>
                        {!linkedTask.startDate && <p className={styles.empty}>حدد تاريخ البدء للمهمة أولاً لعرض حالة المنتجات.</p>}
                        {linkedTask.startDate && (
                          <>
                          <div className={styles.productSliderWrap}>
                            <div className={styles.productSlider} role="list">
                              {(resources || []).map((prod) => {
                                const liveStatus = getProductLiveStatus(prod.id, linkedTask);
                                const sel = (productSelections || []).find(
                                  (s) =>
                                    s.taskId === linkedTask.id &&
                                    s.productId === prod.id &&
                                    String(s.status || 'reserved') !== 'returned'
                                );
                                const isSelected = Boolean(sel);
                                const statusLabel = isSelected
                                  ? `محجوز — ${sel.quantity || 1} قطعة`
                                  : liveStatus === 'booked_this_date' ? 'محجوز في هذا التاريخ' : 'متوفر';
                                const isDisabled = liveStatus === 'booked_this_date' && !isSelected;
                                return (
                                  <div
                                    key={prod.id}
                                    role="button"
                                    tabIndex={0}
                                    className={`${styles.productCard} ${isSelected ? styles.productCardSelected : ''} ${isDisabled ? styles.productCardDisabled : ''}`}
                                    onClick={(e) => {
                                      if (e.target.closest('button')) return;
                                      if (canBookResources && !isDisabled) openProductBookingForm(linkedTask.id, prod.id, linkedTask);
                                    }}
                                    onKeyDown={(e) => { if (e.key === 'Enter' && canBookResources && !isDisabled) openProductBookingForm(linkedTask.id, prod.id, linkedTask); }}
                                  >
                                    {prod.image && (
                                      <div className={styles.productCardImageWrap}>
                                        <img src={prod.image} alt={prod.name} className={styles.productCardImage} />
                                      </div>
                                    )}
                                    <div className={styles.productCardContent}>
                                      <div className={styles.productCardName}>{prod.name}</div>
                                      <div className={styles.productCardStatus}>{statusLabel}</div>
                                      {isSelected && sel.startDate && (
                                        <div className={styles.productCardMeta}>
                                          {sel.startDate}{sel.startTime ? ` ${sel.startTime}` : ''} ← {sel.endDate || sel.startDate}{sel.endTime ? ` ${sel.endTime}` : ''}
                                        </div>
                                      )}
                                    </div>
                                    {canBookResources && (
                                      <button
                                        type="button"
                                        className={isSelected ? styles.productCardUnbook : styles.productCardBook}
                                        disabled={isDisabled}
                                        onClick={(e) => { e.stopPropagation(); openProductBookingForm(linkedTask.id, prod.id, linkedTask); }}
                                      >
                                        {isSelected ? 'إلغاء الحجز' : 'حجز'}
                                      </button>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          {/* فورم تفاصيل الحجز */}
                          {productBookingForm && productBookingForm.taskId === linkedTask.id && (() => {
                              const formProduct = (resources || []).find((p) => p.id === productBookingForm.productId);
                              return (
                            <div className={styles.productBookingFormCard}>
                              <h6 className={styles.productBookingFormTitle}>
                                {formProduct?.image && (
                                  <img src={formProduct.image} alt={formProduct.name} className={styles.productBookingFormTitleImg} />
                                )}
                                تفاصيل حجز: {formProduct?.name}
                              </h6>
                              {formProduct?.description && (
                                <p className={styles.productBookingFormDesc}>
                                  {formProduct.description}
                                </p>
                              )}
                              <div className={styles.productBookingFormGrid}>
                                <label className={styles.productBookingField}>
                                  <span>الكمية المطلوبة</span>
                                  <input
                                    type="number"
                                    min="1"
                                    value={productBookingForm.quantity}
                                    onChange={(e) => setProductBookingForm((f) => ({ ...f, quantity: e.target.value }))}
                                    className={styles.productBookingInput}
                                  />
                                </label>
                                <label className={styles.productBookingField}>
                                  <span>تاريخ البداية</span>
                                  <DateTimeClickWrap className={styles.dateTimeWrap}>
                                    <input
                                      type="date"
                                      value={toDateOnly(productBookingForm.startDate) || ''}
                                      onChange={(e) =>
                                        setProductBookingForm((f) => ({
                                          ...f,
                                          startDate: e.target.value,
                                          endDate: f.endDate && String(f.endDate) < e.target.value ? e.target.value : f.endDate,
                                        }))
                                      }
                                      className={styles.productBookingInput}
                                    />
                                  </DateTimeClickWrap>
                                </label>
                                <label className={styles.productBookingField}>
                                  <span>ساعة البداية</span>
                                  <DateTimeClickWrap className={styles.dateTimeWrap}>
                                    <input
                                      type="time"
                                      value={productBookingForm.startTime}
                                      onChange={(e) => setProductBookingForm((f) => ({ ...f, startTime: e.target.value }))}
                                      className={styles.productBookingInput}
                                    />
                                  </DateTimeClickWrap>
                                </label>
                                <label className={styles.productBookingField}>
                                  <span>تاريخ النهاية</span>
                                  <DateTimeClickWrap className={styles.dateTimeWrap}>
                                    <input
                                      type="date"
                                      value={toDateOnly(productBookingForm.endDate) || ''}
                                      min={toDateOnly(productBookingForm.startDate) || ''}
                                      onChange={(e) => {
                                        const v = e.target.value;
                                        const minV = toDateOnly(productBookingForm.startDate) || '';
                                        if (minV && v && v < minV) {
                                          flashDateFixMsg('تنبيه: تاريخ النهاية لا يمكن أن يكون قبل تاريخ البداية. تم ضبطه تلقائياً.');
                                        }
                                        setProductBookingForm((f) => ({ ...f, endDate: minV && v && v < minV ? minV : v }));
                                      }}
                                      className={styles.productBookingInput}
                                    />
                                  </DateTimeClickWrap>
                                </label>
                                <label className={styles.productBookingField}>
                                  <span>ساعة النهاية</span>
                                  <DateTimeClickWrap className={styles.dateTimeWrap}>
                                    <input
                                      type="time"
                                      value={productBookingForm.endTime}
                                      onChange={(e) => setProductBookingForm((f) => ({ ...f, endTime: e.target.value }))}
                                      className={styles.productBookingInput}
                                    />
                                  </DateTimeClickWrap>
                                </label>
                              </div>
                              {canBookResources && canAckResourceHandover && (
                                <div className={styles.productBookingAcknowledge}>
                                  <p className={styles.acknowledgeText}>
                                    أقر بأنني سأحافظ على المعدات والمنتجات المستلمة أو التي سوف أستلمها قريباً، وأستخدمها بالشكل الصحيح، وأستعيدها في التاريخ والوقت المحددين دون تأخير. وأتحمل مسؤولية أي تلف أو فقدان يلحق بها بسبب إهمالي أو سوء الاستخدام.
                                  </p>
                                  <label className={styles.acknowledgeCheck}>
                                    <input
                                      type="checkbox"
                                      checked={taskDetailAcknowledged}
                                      onChange={(e) => setTaskDetailAcknowledged(e.target.checked)}
                                    />
                                    <span>أقر بما أعلاه</span>
                                  </label>
                                </div>
                              )}
                              <div className={styles.productBookingFormActions}>
                                <button type="button" className={styles.submitBtn} onClick={confirmProductBooking}>تأكيد الحجز</button>
                                <button type="button" className={styles.secondaryBtn} onClick={() => setProductBookingForm(null)}>إلغاء</button>
                              </div>
                            </div>
                          ); })()}
                          </>
                        )}
                        </>
                        )}

                        {showProjectCommentsLogPanel && (
                        <>
                        <h6 className={styles.subSectionTitle}>التعليقات وسجل المشروع</h6>
                        {canReplaceCommentAttachments && (
                          <p className={styles.sectionHint} style={{ marginTop: '-0.35rem', marginBottom: '0.75rem' }}>
                            من لديه صلاحية الاستبدال يمكنه تحميل المرفق، تعديله خارج النظام، ثم الضغط «استبدال الملف» لرفع النسخة الجديدة في نفس الموضع (للمصمم/بقية الفريق).
                          </p>
                        )}
                        <div className={styles.projectCommentsLayout}>
                          <div className={styles.projectCommentsCol}>
                            <div className={styles.commentBox}>
                              <input
                                ref={replaceAttachmentFileRef}
                                type="file"
                                className={styles.hiddenFileInput}
                                aria-label="اختيار ملف لاستبدال مرفق موجود"
                                onChange={onReplaceAttachmentFileChange}
                              />
                              <div className={styles.commentFeedHeader}>التعليقات والمرفقات</div>
                              {taskDetailComments.length > 0 ? (
                                <div className={styles.commentFeed}>
                                  {[...taskDetailComments]
                                    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
                                    .map((c) => (
                                    <div key={c.id} className={styles.commentCard}>
                                      <div className={styles.commentHeader}>
                                        <span className={styles.commentAuthor}>{userName(c.userId)}</span>
                                        <span className={styles.commentTime}>
                                          {formatRelativeTimeAr(c.createdAt)}
                                        </span>
                                      </div>
                                      {c.comment && <p className={styles.commentText}>{c.comment}</p>}
                                      {c.attachments?.length > 0 && (
                                        <div className={styles.commentAttachList}>
                                          {c.attachments.map((att, i) => {
                                            const href = att.url || att.data;
                                            const mime = att.type || '';
                                            const isImg = mime.startsWith('image/') && href;
                                            return (
                                              <div key={`${c.id}-att-${i}`} className={styles.commentAttachRow}>
                                                {isImg ? (
                                                  <a href={href} target="_blank" rel="noreferrer" className={styles.commentImgWrap} title={att.name}>
                                                    <img src={href} alt={att.name} className={styles.commentImgThumb} />
                                                  </a>
                                                ) : (
                                                  <span className={styles.commentFileName}>📎 {att.name}</span>
                                                )}
                                                <div className={styles.commentAttachRowActions}>
                                                  {href ? (
                                                    <a href={href} download={att.name} className={styles.commentAttachActionBtn}>
                                                      تحميل
                                                    </a>
                                                  ) : null}
                                                  {canReplaceCommentAttachments && /^\d+$/.test(String(c.id)) ? (
                                                    <button
                                                      type="button"
                                                      className={styles.commentAttachActionBtn}
                                                      disabled={replaceAttachmentLoadingKey === `${c.id}-${i}`}
                                                      onClick={() => openReplaceAttachmentPicker(c.id, i)}
                                                    >
                                                      {replaceAttachmentLoadingKey === `${c.id}-${i}` ? 'جاري الاستبدال…' : 'استبدال الملف'}
                                                    </button>
                                                  ) : null}
                                                </div>
                                              </div>
                                            );
                                          })}
                                        </div>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <p className={styles.commentEmpty}>لا توجد تعليقات بعد — اكتب أدناه.</p>
                              )}
                              {canUsePrivateCommentBox && (
                                <div className={styles.commentInputWrap}>
                                  <textarea
                                    className={styles.commentInput}
                                    value={privateComment}
                                    onChange={(e) => setPrivateComment(e.target.value)}
                                    placeholder="أضف تعليقاً…"
                                    rows={3}
                                  />
                                  {canAttachFilesToPrivateComment && (
                                    <>
                                      <input
                                        ref={privateCommentFileRef}
                                        type="file"
                                        multiple
                                        className={styles.hiddenFileInput}
                                        aria-label="إرفاق ملفات للملاحظة"
                                        onChange={(e) => setPrivateCommentFiles(Array.from(e.target.files || []))}
                                      />
                                      <div className={styles.commentFileRow}>
                                        <button
                                          type="button"
                                          className={`${styles.secondaryBtn} ${styles.privateCommentAttachBtn}`}
                                          onClick={() => privateCommentFileRef.current?.click()}
                                        >
                                          إرفاق ملفات
                                        </button>
                                        {privateCommentFiles.length > 0 && (
                                          <ul className={styles.commentFileList}>
                                            {privateCommentFiles.map((f, i) => (
                                              <li key={`${f.name}-${i}`}>
                                                {f.name}
                                                <button
                                                  type="button"
                                                  className={styles.commentFileRemove}
                                                  onClick={() =>
                                                    setPrivateCommentFiles((prev) => prev.filter((_, j) => j !== i))
                                                  }
                                                >
                                                  إزالة
                                                </button>
                                              </li>
                                            ))}
                                          </ul>
                                        )}
                                      </div>
                                    </>
                                  )}
                                  <div className={styles.commentActions}>
                                    <button
                                      type="button"
                                      className={styles.submitBtn}
                                      disabled={!privateComment.trim() && privateCommentFiles.length === 0}
                                      onClick={savePrivateComment}
                                    >
                                      إرسال
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>
                          <aside className={styles.projectUpdateAside} aria-label="آخر تحديث للمشروع">
                            <div className={styles.projectUpdateAsideHeader}>آخر تحديث للمشروع</div>
                            {(() => {
                              const sb = selectedBooking;
                              if (!sb) return null;
                              const entries = projectActivityLogById[String(sb.id)] || [];

                              const renderEntryCard = (entry, idx) => {
                                const rows =
                                  Array.isArray(entry.changes) && entry.changes.length > 0
                                    ? entry.changes
                                    : entry.field
                                      ? [
                                          {
                                            field: entry.field,
                                            fromLabel: entry.fromLabel,
                                            toLabel: entry.toLabel,
                                          },
                                        ]
                                      : [];
                                if (rows.length === 0) {
                                  return (
                                    <div key={`${entry.at}-${idx}`} className={styles.projectChangeCard}>
                                      <p className={styles.changeLogSummaryMuted}>لا يوجد تفاصيل للتغيير.</p>
                                    </div>
                                  );
                                }
                                let absDate = '';
                                try {
                                  absDate = new Date(entry.at).toLocaleString('ar-SA', {
                                    dateStyle: 'medium',
                                    timeStyle: 'short',
                                  });
                                } catch (_) {
                                  absDate = '';
                                }
                                return (
                                  <div key={`${entry.at}-${idx}`} className={styles.projectChangeCard}>
                                    {entry.optimistic && (
                                      <div className={styles.changeLogPending}>جاري المزامنة مع السيرفر…</div>
                                    )}
                                    <div className={styles.changeLogMetaTop}>
                                      <span className={styles.changeLogBy}>{entry.byName || '—'}</span>
                                      {absDate && (
                                        <time className={styles.changeLogAbsolute} dateTime={entry.at}>
                                          {absDate}
                                        </time>
                                      )}
                                      <span className={styles.changeLogWhenRel}>
                                        ({formatRelativeTimeAr(entry.at)})
                                      </span>
                                    </div>
                                    {rows.map((ch, i) => (
                                      <div
                                        key={`${ch.field}-${i}`}
                                        className={i < rows.length - 1 ? styles.changeLogBlock : styles.changeLogBlockLast}
                                      >
                                        <div className={styles.changeLogFieldTag}>{ch.field}</div>
                                        <div className={styles.changeLogTransition}>
                                          <span className={styles.changeLogPillOld}>{ch.fromLabel}</span>
                                          <span className={styles.changeLogArrow} aria-hidden>→</span>
                                          <span className={styles.changeLogPillNew}>{ch.toLabel}</span>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                );
                              };

                              if (entries.length > 0) {
                                return (
                                  <div className={styles.projectActivityScroll} role="log" aria-live="polite">
                                    {entries.map((entry, idx) => renderEntryCard(entry, idx))}
                                  </div>
                                );
                              }
                              return (
                                <div className={styles.projectChangeCard}>
                                  {sb.updatedByName ? (
                                    <p className={styles.changeLogSummary}>
                                      آخر من عدّل المشروع: <strong>{sb.updatedByName}</strong>
                                    </p>
                                  ) : (
                                    <p className={styles.changeLogSummaryMuted}>
                                      عند تعديل المشروع (الجدول أو «تعديل المشروع») يظهر هنا التاريخ ومن نفّذ التغيير وقبل/بعد لكل حقل تغيّر.
                                    </p>
                                  )}
                                  {sb.updatedAt && (
                                    <p className={styles.changeLogWhen}>{formatRelativeTimeAr(typeof sb.updatedAt === 'string' ? sb.updatedAt : new Date(sb.updatedAt).toISOString())}</p>
                                  )}
                                  <div className={styles.changeLogCurrentRow}>
                                    <span className={styles.changeLogLabel}>الحالة الحالية</span>
                                    <span className={bookingStatusBadgeClass(sb.status, styles)}>{getBookingStatusLabel(sb.status, STATUS_OPTIONS_BOOKING)}</span>
                                  </div>
                                </div>
                              );
                            })()}
                          </aside>
                        </div>
                        </>
                        )}

                        {(hasPermission('resources.requestMissing') || hasPermission('resources.requestBooked') || taskDetailSupportRequests.length > 0) && (
                        <>
                        <h6 className={styles.subSectionTitle}>نظام طلبات الدعم</h6>
                        <p className={styles.supportWorkflowHint}>
                          المسار: موظف → مشرف → مدير → (اختياري) مدير عام → مشرف يُبلغ الموظف ويُغلق الطلب.
                        </p>

                        {(hasPermission('resources.requestMissing') || hasPermission('resources.requestBooked')) && (
                          !requestForm ? (
                            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
                              {hasPermission('resources.requestMissing') && (
                              <button type="button" className={styles.secondaryBtn} onClick={() => setRequestForm({ type: 'missing_product', productId: '' })}>
                                المنتج غير موجود
                              </button>
                              )}
                              {hasPermission('resources.requestBooked') && (
                              <button type="button" className={styles.secondaryBtn} onClick={() => setRequestForm({ type: 'product_booked', productId: '' })}>
                                المنتج محجوز في هذا التاريخ
                              </button>
                              )}
                            </div>
                          ) : (
                            <div className={styles.requestFormInline}>
                              <p className={styles.requestFormLabel}>
                                {requestForm.type === 'missing_product' ? 'اكتب اسم المنتج غير الموجود:' : 'حدد المنتج المحجوز في هذا التاريخ:'}
                              </p>
                              {requestForm.type === 'missing_product' ? (
                                <input
                                  type="text"
                                  className={styles.input}
                                  placeholder="اكتب اسم المنتج..."
                                  value={requestForm.productText || ''}
                                  onChange={(e) => setRequestForm((f) => ({ ...f, productText: e.target.value }))}
                                />
                              ) : (
                                <select
                                  className={styles.select}
                                  value={requestForm.productId}
                                  onChange={(e) => setRequestForm((f) => ({ ...f, productId: e.target.value }))}
                                >
                                  <option value="">اختر المنتج</option>
                                  {(resources || []).map((p) => (
                                    <option key={p.id} value={p.id}>{p.name}</option>
                                  ))}
                                </select>
                              )}
                              <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem' }}>
                                <button
                                  type="button"
                                  className={styles.resolveBtn}
                                  disabled={requestForm.type === 'missing_product' ? !requestForm.productText?.trim() : !requestForm.productId}
                                  onClick={() => createRequestForSupervisor(requestForm.type, requestForm.productId, requestForm.productText)}
                                >
                                  إرسال للمشرف
                                </button>
                                <button type="button" className={styles.secondaryBtn} onClick={() => setRequestForm(null)}>
                                  إلغاء
                                </button>
                              </div>
                            </div>
                          )
                        )}

                        {taskDetailSupportRequests.length > 0 && (
                          <div className={styles.supportWorkflowList}>
                            {taskDetailSupportRequests.map((sr) => {
                              const wfOrder = ['pending_supervisor', 'pending_admin', 'pending_super_admin', 'awaiting_supervisor_delivery', 'closed'];
                              const wfLabels = ['المشرف', 'المدير', 'المدير العام', 'المشرف يُبلغ الموظف', 'مكتمل'];
                              const curIdx = Math.max(0, wfOrder.indexOf(sr.workflowStatus || 'pending_supervisor'));
                              const mainLabels = {
                                pending_supervisor: 'بانتظار المشرف لمراجعته وإرسال الطلب للمدير',
                                /** نص احتياطي فقط — الشرح الطويل لمرحلة المدير يُعرض لمن يتخذ القرار (انظر أسفل) */
                                pending_admin: 'الطلب عند المدير.',
                                pending_super_admin: 'الطلب عند المدير العام — احفظ القرار ثم سلّم للمشرف بزر منفصل',
                                awaiting_supervisor_delivery:
                                  'بعد تسليم المدير: على المشرف إبلاغ الموظف بالنتيجة ثم إنهاء الطلب.',
                                closed: 'تم إغلاق الطلب',
                              };
                              const managerStageFullHint =
                                'الطلب عند المدير — القرار والتصعيد؛ ثم «تسليم النتيجة للمشرف» فقط (المدير لا يُبلغ الموظف مباشرة)';
                              const statusMain = (() => {
                                if (sr.workflowStatus === 'pending_admin' && sr.adminDecision) {
                                  if (canResolveSupportAsAdmin) {
                                    return 'تم تسجيل قرار المدير — اضغط «تسليم النتيجة للمشرف» لإيصال النتيجة إلى المشرف لإبلاغ الموظف';
                                  }
                                  if (canSupervisorHandleSupport) {
                                    return 'بانتظار المدير ليضغط «تسليم النتيجة للمشرف». بعدها تظهر هنا أزرار إبلاغ الموظف وإنهاء الطلب (سواء كان القرار توفيراً أو إلغاءً).';
                                  }
                                }
                                if (sr.workflowStatus === 'pending_admin' && !sr.adminDecision) {
                                  if (canResolveSupportAsAdmin) {
                                    return managerStageFullHint;
                                  }
                                  if (canSupervisorHandleSupport) {
                                    return 'الطلب عند المدير — بانتظار اتخاذ القرار.';
                                  }
                                }
                                if (sr.workflowStatus === 'pending_super_admin' && sr.superAdminMessage) {
                                  return 'تم حفظ قرار المدير العام — اضغط «تسليم للمشرف» لإيصال النتيجة';
                                }
                                if (sr.workflowStatus === 'awaiting_supervisor_delivery') {
                                  if (canDeliverSupportToEmployee) {
                                    return mainLabels.awaiting_supervisor_delivery;
                                  }
                                  if (canResolveSupportAsAdmin) {
                                    return 'سلّمت النتيجة للمشرف — دور المدير انتهى؛ سجّل دخولك كمشرف لإبلاغ الموظف وإغلاق الطلب.';
                                  }
                                }
                                return mainLabels[sr.workflowStatus] || mainLabels.pending_supervisor;
                              })();
                              return (
                                <div key={sr.id} className={styles.supportWorkflowCard}>
                                  <div className={styles.supportWorkflowEvent}>
                                    <span className={styles.supportWorkflowEventBadge}>الفعالية / المشروع</span>
                                    <strong className={styles.supportWorkflowEventTitle}>
                                      {sr.eventHeadline || selectedBooking?.subject || selectedBooking?.name || '—'}
                                    </strong>
                                    {(sr.eventSubtitle || linkedTask?.name) && (
                                      <span className={styles.meta}>{sr.eventSubtitle || linkedTask?.name}</span>
                                    )}
                                  </div>
                                  <div className={styles.supportWorkflowBody}>
                                    <div className={styles.supportWorkflowTypeRow}>
                                      <span className={styles.requestTypeTag}>
                                        {sr.type === 'missing_product' ? 'منتج غير متوفر' : 'منتج محجوز'}
                                      </span>
                                      <span className={styles.supportWorkflowProduct}>{sr.productName || sr.message}</span>
                                      <span className={styles.meta}>{new Date(sr.createdAt).toLocaleString('ar-SA')}</span>
                                    </div>
                                    <div className={styles.supportWorkflowPipeline}>
                                      {wfOrder.map((step, i) => {
                                        const isClosed = sr.workflowStatus === 'closed';
                                        const done = isClosed ? i < wfOrder.length - 1 : i < curIdx;
                                        const current = isClosed ? i === wfOrder.length - 1 : i === curIdx;
                                        return (
                                          <span
                                            key={step}
                                            className={
                                              `${styles.supportWorkflowStep} ${
                                                done ? styles.supportWorkflowStepDone : ''
                                              } ${current ? styles.supportWorkflowStepCurrent : ''}`
                                            }
                                          >
                                            {wfLabels[i]}
                                          </span>
                                        );
                                      })}
                                    </div>
                                    <p className={styles.supportWorkflowStatusMain}>{statusMain}</p>
                                    {sr.adminMessage ? (
                                      <p className={styles.supportNote}><strong>من المدير:</strong> {sr.adminMessage}</p>
                                    ) : null}
                                    {sr.superAdminMessage ? (
                                      <p className={styles.supportNote}><strong>من المدير العام:</strong> {sr.superAdminMessage}</p>
                                    ) : null}
                                    {sr.adminDecision === 'provide_product' && sr.workflowStatus !== 'closed' && (
                                      <p className={styles.supportHint}>نوع القرار: توفير المنتج</p>
                                    )}
                                    {sr.adminDecision === 'cancel_booking' && sr.workflowStatus !== 'closed' && (
                                      <p className={styles.supportHint}>نوع القرار: إلغاء الحجز</p>
                                    )}
                                    {sr.supervisorToEmployeeMessage ? (
                                      <p className={styles.supportNote}><strong>رسالة للموظف:</strong> {sr.supervisorToEmployeeMessage}</p>
                                    ) : null}

                                    <div className={styles.supportWorkflowActions}>
                                      {canSupervisorHandleSupport && sr.workflowStatus === 'pending_supervisor' && (
                                        <button type="button" className={styles.escalateBtn} onClick={() => supervisorForwardToAdminFlow(sr)}>
                                          إرسال للمدير
                                        </button>
                                      )}
                                      {canResolveSupportAsAdmin && sr.workflowStatus === 'pending_admin' && (
                                        <>
                                          {!sr.adminDecision && (
                                            <button type="button" className={styles.secondaryBtn} onClick={() => adminEscalateToSuperAdmin(sr)}>
                                              تصعيد للمدير العام
                                            </button>
                                          )}
                                          {hasPermission('support.resolveRequest') && (
                                            <button type="button" className={styles.resolveBtn} onClick={() => adminRecordSupportDecision(sr, 'provide_product')}>
                                              حفظ قرار: توفير المنتج
                                            </button>
                                          )}
                                          {hasPermission('support.cancelRequest') && (
                                            <button type="button" className={styles.cancelBookingBtn} onClick={() => adminRecordSupportDecision(sr, 'cancel_booking')}>
                                              حفظ قرار: إلغاء الحجز
                                            </button>
                                          )}
                                          {sr.adminDecision && (
                                            <button
                                              type="button"
                                              className={styles.escalateBtn}
                                              disabled={supportForwardLoadingId === String(sr.id)}
                                              onClick={() => adminForwardDecisionToSupervisor(sr)}
                                            >
                                              {supportForwardLoadingId === String(sr.id) ? 'جاري التسليم…' : 'تسليم النتيجة للمشرف (لإبلاغ الموظف)'}
                                            </button>
                                          )}
                                        </>
                                      )}
                                      {isSuperAdmin && sr.workflowStatus === 'pending_super_admin' && (
                                        <>
                                          <textarea
                                            className={styles.commentInput}
                                            rows={3}
                                            placeholder="نص قرار المدير العام..."
                                            value={superAdminResolutionTexts[sr.id] ?? sr.superAdminMessage ?? ''}
                                            onChange={(e) => setSuperAdminResolutionTexts((t) => ({ ...t, [sr.id]: e.target.value }))}
                                          />
                                          <button type="button" className={styles.submitBtn} onClick={() => superAdminRecordResolution(sr)}>
                                            حفظ قرار المدير العام
                                          </button>
                                          {!!(sr.superAdminMessage && String(sr.superAdminMessage).trim()) && (
                                            <button
                                              type="button"
                                              className={styles.escalateBtn}
                                              disabled={supportForwardLoadingId === String(sr.id)}
                                              onClick={() => superAdminForwardToSupervisor(sr)}
                                            >
                                              {supportForwardLoadingId === String(sr.id) ? 'جاري التسليم…' : 'تسليم النتيجة للمشرف'}
                                            </button>
                                          )}
                                        </>
                                      )}
                                      {canDeliverSupportToEmployee && sr.workflowStatus === 'awaiting_supervisor_delivery' && (
                                        <>
                                          <textarea
                                            className={styles.commentInput}
                                            rows={2}
                                            placeholder="رسالة للموظف (اختياري) — أنت المشرف تُبلغ الموظف بعد وصول قرار المدير"
                                            value={supportNotifyTexts[sr.id] || ''}
                                            onChange={(e) => setSupportNotifyTexts((t) => ({ ...t, [sr.id]: e.target.value }))}
                                          />
                                          <button type="button" className={styles.secondaryBtn} onClick={() => supervisorSaveEmployeeMessage(sr)}>
                                            حفظ رسالة الموظف
                                          </button>
                                          <button type="button" className={styles.escalateBtn} onClick={() => supervisorCloseRequestFlow(sr)}>
                                            تسليم النتيجة للموظف وإنهاء الطلب
                                          </button>
                                          {sr.adminDecision === 'cancel_booking' && (
                                            <p className={styles.supportHint}>
                                              قرار «إلغاء الحجز» يُبلَّغ الموظف فقط؛ التواصل مع العميل وإلغاء الحجز فعلياً (إن لزم) يتم يدوياً من الموظف — لا يُعدَّل حالة الحجز في النظام من هذا المسار.
                                            </p>
                                          )}
                                        </>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                        </>
                        )}

                        {showBookingCompletionPanel && (
                        <>
                        <h6 className={styles.subSectionTitle}>إتمام المشروع ومراجعته</h6>
                        <p className={styles.supportWorkflowHint}>
                          المسار: موظف (تم الانتهاء) → قيد المراجعة → مشرف/مدير (اعتماد).
                        </p>
                        <div className={styles.supportWorkflowCard}>
                          <div className={styles.supportWorkflowBody}>
                            <div className={styles.supportWorkflowPipeline}>
                              {['الموظف', 'قيد المراجعة', 'اعتماد'].map((label, i) => {
                                const isApproved = selectedBooking.status === 'completed';
                                const isReview =
                                  selectedBooking.status === 'pending' && selectedBooking.employeeCompletedAt;
                                const curIdx = isApproved ? 2 : isReview ? 1 : 0;
                                const done = i < curIdx;
                                const current = i === curIdx;
                                return (
                                  <span
                                    key={label}
                                    className={`${styles.supportWorkflowStep} ${done ? styles.supportWorkflowStepDone : ''} ${current ? styles.supportWorkflowStepCurrent : ''}`}
                                  >
                                    {label}
                                  </span>
                                );
                              })}
                            </div>
                            {canSubmitBookingForReview && selectedBooking.status === 'in_progress' && (
                              <>
                                <p className={styles.supportWorkflowStatusMain}>
                                  عند الانتهاء من العمل على المشروع، اضغط «تم الانتهاء» للمراجعة.
                                </p>
                                <div className={styles.supportWorkflowActions}>
                                  <button
                                    type="button"
                                    className={styles.resolveBtn}
                                    disabled={bookingCompletionLoadingId === String(selectedBooking.id)}
                                    onClick={() => openCompletionPledgeDialog(selectedBooking.id)}
                                  >
                                    {bookingCompletionLoadingId === String(selectedBooking.id) ? 'جاري الإرسال…' : 'تم الانتهاء'}
                                  </button>
                                </div>
                              </>
                            )}
                            {selectedBooking.employeeCompletedAt && selectedBooking.status === 'pending' && (
                              <>
                                <p className={styles.supportWorkflowStatusMain}>
                                  {canReviewBookingCompletion
                                    ? 'المشروع بانتظار مراجعتك — اعتمده كمكتمل.'
                                    : 'تم إرسال المشروع للمراجعة — بانتظار المشرف أو المدير.'}
                                </p>
                                {selectedBooking.employeeCompletedAt && (
                                  <p className={styles.meta}>
                                    أُرسل للمراجعة: {new Date(selectedBooking.employeeCompletedAt).toLocaleString('ar-SA')}
                                  </p>
                                )}
                                {canReviewBookingCompletion && (
                                  <div className={styles.supportWorkflowActions}>
                                    <button
                                      type="button"
                                      className={styles.resolveBtn}
                                      disabled={bookingCompletionLoadingId === String(selectedBooking.id)}
                                      onClick={() => openApprovalPledgeDialog(selectedBooking.id)}
                                    >
                                      {bookingCompletionLoadingId === String(selectedBooking.id) ? 'جاري المعالجة…' : 'اعتماد — مكتمل'}
                                    </button>
                                  </div>
                                )}
                              </>
                            )}
                            {selectedBooking.status === 'completed' && selectedBooking.employeeCompletedAt && (
                              <p className={styles.supportWorkflowStatusMain}>تم اعتماد المشروع كمكتمل.</p>
                            )}
                          </div>
                        </div>
                        </>
                        )}

                        <div className={styles.detailBlock} style={{ marginTop: '1.5rem' }}>
                          <button type="button" className={styles.submitBtn} onClick={() => setSelectedBookingId(null)}>
                            إغلاق
                          </button>
                        </div>
                      </>
                    ) : hasPermission('resources.viewTable') ? (
                      <>
                        <h5 className={styles.subSectionTitle}>٢. جدول المنتجات وحجز الموارد</h5>
                        <p className={styles.empty}>أضف مهمة مرتبطة بالمشروع أولاً لتفعيل جدول المنتجات وحجز الموارد.</p>
                        <div className={styles.detailBlock} style={{ marginTop: '1.5rem' }}>
                          <button type="button" className={styles.submitBtn} onClick={() => setSelectedBookingId(null)}>
                            إغلاق
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className={styles.detailBlock} style={{ marginTop: '1.5rem' }}>
                        <button type="button" className={styles.submitBtn} onClick={() => setSelectedBookingId(null)}>
                          إغلاق
                        </button>
                      </div>
                    )}
                    </div>
                  </div>
                )}
              </>
            )}
          </section>
        )}

        {activeTab === 'bookingRegistry' && hasPermission('bookings.registry') && <BookingRegistryTab />}

        {activeTab === 'survey' && canCrowdsManage && (
          <SurveyAdminTab
            bookingId={searchParams.get('booking_id') || ''}
            onSelectBooking={selectSurveyBooking}
          />
        )}

        {activeTab === 'attendance' && canAttendance && (
          <AttendanceAdminTab
            bookingId={searchParams.get('booking_id') || ''}
            onSelectBooking={selectAttendanceBooking}
          />
        )}

        {activeTab === 'seo' && canUseSystemInterfaces && activeSeoInterface !== 'blog' && activeSeoInterface !== 'services' && (
          <SeoTab />
        )}

        {/* --- Booking services (for public booking form) --- */}
        {activeTab === 'bookingServices' && hasPermission('booking_services.view') && (
          <section className={styles.section}>
            <h3 className={styles.sectionTitle}>خدمات الحجز</h3>
            <p className={styles.sectionHint}>
              هذه القائمة خاصة بنموذج الحجز في الواجهة الرئيسية (اختر الخدمة). لا علاقة لها بخدمات الصفحة الرئيسية.
            </p>
            {!bookingServiceForm ? (
              <>
                {hasPermission('booking_services.add') && (
                  <button type="button" className={styles.addBtn} onClick={addBookingService}>
                    إضافة خدمة
                  </button>
                )}
                {bookingServicesLoading && (bookingServiceOptions || []).length === 0 ? (
                  <p className={styles.empty}>جاري تحميل الخدمات…</p>
                ) : (
                <ul className={styles.list}>
                  {[...(bookingServiceOptions || [])]
                    .sort((a, b) => String(a.title || '').localeCompare(String(b.title || ''), 'ar'))
                    .map((s) => (
                      <li key={s.id} className={styles.listItem}>
                        <div>
                          <strong>{s.title || '—'}</strong>
                          <p className={styles.meta} style={{ margin: '0.15rem 0 0' }}>
                            القسم: {s.department_name || deptName(String(s.department_id || '')) || '—'} ·
                            المشرف: {s.supervisor_name || (departments || []).find((d) => String(d.id) === String(s.department_id))?.supervisorName || '—'} ·
                            الحالة: {s.is_active === false ? 'مخفي' : 'ظاهر'}
                          </p>
                        </div>
                        {(hasPermission('services.edit') || hasPermission('services.delete')) && (
                          <div className={styles.actions}>
                            {hasPermission('booking_services.edit') && (
                              <button type="button" className={styles.secondaryBtn} onClick={() => editBookingService(s)}>
                                تعديل
                              </button>
                            )}
                            {hasPermission('booking_services.delete') && (
                              <button type="button" className={styles.dangerBtn} onClick={() => deleteBookingService(s.id)}>
                                حذف
                              </button>
                            )}
                          </div>
                        )}
                      </li>
                    ))}
                </ul>
                )}
              </>
            ) : (
              <div className={styles.formCard}>
                <h4>{bookingServiceForm.id ? 'تعديل خدمة' : 'إضافة خدمة'}</h4>
                <label className={styles.field}>
                  <span>اسم الخدمة</span>
                  <input
                    type="text"
                    value={bookingServiceForm.title}
                    onChange={(e) => setBookingServiceForm((f) => ({ ...f, title: e.target.value }))}
                    placeholder="مثال: تنظيم المؤتمرات"
                  />
                </label>
                <label className={styles.field}>
                  <span>القسم الذي تُحوَّل له هذه الخدمة</span>
                  <select
                    className={styles.select}
                    value={bookingServiceForm.departmentId || ''}
                    onChange={(e) => setBookingServiceForm((f) => ({ ...f, departmentId: e.target.value }))}
                  >
                    <option value="">اختر القسم</option>
                    {(departments || []).map((d) => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                  {bookingServiceForm.departmentId && (
                    <p className={styles.meta} style={{ margin: '0.25rem 0 0' }}>
                      سيتم توجيه الطلب لمشرف القسم: {(departments || []).find((d) => String(d.id) === String(bookingServiceForm.departmentId))?.supervisorName || '—'}
                    </p>
                  )}
                </label>
                <label className={styles.field} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <input
                    type="checkbox"
                    checked={bookingServiceForm.is_active !== false}
                    onChange={(e) => setBookingServiceForm((f) => ({ ...f, is_active: e.target.checked }))}
                  />
                  <span>ظاهر في نموذج الحجز</span>
                </label>
                <div className={styles.formActions}>
                  <button type="button" className={styles.submitBtn} onClick={saveBookingService}>
                    حفظ
                  </button>
                  <button type="button" className={styles.secondaryBtn} onClick={cancelBookingServiceForm}>
                    إلغاء
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        {/* --- Services (via واجهات النظام) --- */}
        {activeTab === 'seo' && activeSeoInterface === 'services' && hasPermission('services.view') && (
          <section className={styles.section}>
            <button type="button" className={styles.secondaryBtn} onClick={backToSystemInterfacesHub} style={{ marginBottom: '1rem' }}>
              ← كل واجهات النظام
            </button>
            <h3 className={styles.sectionTitle}>إدارة الفعاليات والخدمات</h3>
            <SeoPagePanel
              pageKey="services"
              title="سيو قسم خدماتنا"
              canEdit={hasPermission('services.edit')}
            />
            <ServicesSectionPanel canEdit={hasPermission('services.edit')} />
            {!serviceForm ? (
              <>
                {hasPermission('services.add') && <button type="button" className={styles.addBtn} onClick={addService}>إضافة فعالية</button>}
                <ul className={styles.list}>
                  {services.map((s) => (
                    <li key={s.id} className={styles.listItem}>
                      <div className={styles.listItemContent}>
                        {s.customImage && <img src={s.customImage} alt="" className={styles.listThumb} />}
                        <div>
                          <strong>{s.title}</strong>
                          <span className={styles.meta}>{(s.desc || '').slice(0, 50)}…</span>
                        </div>
                      </div>
                      {(hasPermission('services.edit') || hasPermission('services.delete')) && (
                        <div className={styles.actions}>
                          {hasPermission('services.edit') && <button type="button" className={styles.secondaryBtn} onClick={() => editService(s)}>تعديل</button>}
                          {hasPermission('services.delete') && <button type="button" className={styles.dangerBtn} onClick={() => deleteService(s.id)}>حذف</button>}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
                <h4 className={styles.subSectionTitle}>عرض الفعاليات</h4>
                {virtualEventForm ? (
                  <div className={styles.formCard}>
                    <h4>{virtualEventForm.id ? 'تعديل صورة' : `إضافة صورة${virtualEventForm.serviceId ? ` — ${(services || []).find((s) => String(s.id) === String(virtualEventForm.serviceId))?.title || ''}` : ''}`}</h4>
                    <label className={styles.field}>
                      <span>وصف الصورة (اختياري)</span>
                      <input type="text" value={virtualEventForm.title} onChange={(e) => setVirtualEventForm((f) => ({ ...f, title: e.target.value }))} placeholder="وصف قصير..." />
                    </label>
                    <div className={styles.field}>
                      <span>الصورة</span>
                      <input ref={virtualEventFileRef} type="file" accept="image/*" onChange={onVirtualEventImageChange} className={styles.hiddenInput} aria-hidden />
                      {virtualEventForm.image ? (
                        <div className={styles.imageRow}>
                          <img src={virtualEventForm.image} alt="" className={styles.previewImg} />
                          <div className={styles.imageActions}>
                            <button type="button" className={styles.secondaryBtn} onClick={() => virtualEventFileRef.current?.click()}>تغيير</button>
                            <button type="button" className={styles.dangerBtn} onClick={removeVirtualEventImage}>إزالة</button>
                          </div>
                        </div>
                      ) : (
                        <button type="button" className={styles.secondaryBtn} onClick={() => virtualEventFileRef.current?.click()}>اختر صورة</button>
                      )}
                    </div>
                    <div className={styles.formActions}>
                      <button type="button" className={styles.submitBtn} onClick={saveVirtualEvent} disabled={!virtualEventForm.image}>حفظ</button>
                      <button type="button" className={styles.secondaryBtn} onClick={cancelVirtualEventForm}>إلغاء</button>
                    </div>
                  </div>
                ) : (
                  <>
                    {(services || []).map((svc) => {
                      const svcPhotos = (virtualEventsItems || []).filter((x) => String(x.serviceId) === String(svc.id));
                      return (
                        <div key={svc.id} className={styles.virtualDeptSection}>
                          <div className={styles.virtualDeptHeader}>
                            <h5 className={styles.virtualDeptTitle}>{svc.title}</h5>
                            {hasPermission('services.virtualAdd') && (
                              <button type="button" className={styles.secondaryBtn} onClick={() => addVirtualEvent(svc.id)}>إضافة صورة</button>
                            )}
                          </div>
                          {svcPhotos.length === 0
                            ? <p className={styles.empty} style={{ margin: '0.35rem 0' }}>لا توجد صور بعد.</p>
                            : (
                              <div className={styles.galleryAdminGrid}>
                                {svcPhotos.map((item) => (
                                  <div key={item.id} className={styles.galleryAdminItem}>
                                    <img src={item.image} alt={item.title} className={styles.galleryAdminThumb} />
                                    {item.title && <p style={{ fontSize: '0.78rem', margin: '0.25rem 0 0.4rem', fontWeight: 600, textAlign: 'center', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.title}</p>}
                                    {(hasPermission('services.virtualEdit') || hasPermission('services.virtualDelete')) && (
                                      <div className={styles.galleryAdminActions}>
                                        {hasPermission('services.virtualEdit') && <button type="button" className={styles.secondaryBtn} onClick={() => editVirtualEvent(item)}>تغيير</button>}
                                        {hasPermission('services.virtualDelete') && <button type="button" className={styles.dangerBtn} onClick={() => deleteVirtualEvent(item.id)}>حذف</button>}
                                      </div>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )
                          }
                        </div>
                      );
                    })}
                  </>
                )}
              </>
            ) : (
                <div className={styles.formCard}>
                  <h4>{serviceForm.id ? 'تعديل الخدمة' : 'إضافة فعالية'}</h4>
                  <label className={styles.field}>
                    <span>اسم الفعالية</span>
                    <input type="text" value={serviceForm.title} onChange={(e) => setServiceForm((f) => ({ ...f, title: e.target.value }))} placeholder="عنوان الخدمة" />
                  </label>
                  <label className={styles.field}>
                    <span>الوصف</span>
                    <textarea value={serviceForm.desc} onChange={(e) => setServiceForm((f) => ({ ...f, desc: e.target.value }))} placeholder="وصف الخدمة" rows={3} />
                  </label>
                  <div className={styles.field}>
                    <span>الصورة</span>
                    {serviceForm.customImage ? (
                      <div className={styles.imageRow}>
                        <img src={serviceForm.customImage} alt="" className={styles.previewImg} />
                        <div className={styles.imageActions}>
                          <input ref={serviceFileRef} type="file" accept="image/*" onChange={onServiceImageChange} className={styles.hiddenInput} aria-hidden />
                          <button type="button" className={styles.secondaryBtn} onClick={triggerServiceFile}>تغيير</button>
                          <button type="button" className={styles.dangerBtn} onClick={removeServiceImage}>إزالة</button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <input ref={serviceFileRef} type="file" accept="image/*" onChange={onServiceImageChange} className={styles.hiddenInput} aria-hidden />
                        <button type="button" className={styles.secondaryBtn} onClick={triggerServiceFile}>اختر صورة</button>
                      </>
                    )}
                  </div>
                  <label className={styles.field}>
                    <span>رابط يوتيوب (اختياري)</span>
                    <input
                      type="url"
                      value={serviceForm.youtube || ''}
                      onChange={(e) => setServiceForm((f) => ({ ...f, youtube: e.target.value.trim() }))}
                      placeholder="https://youtube.com/..."
                    />
                  </label>
                  <div className={styles.formActions}>
                    <button type="button" className={styles.submitBtn} onClick={saveService}>حفظ</button>
                    <button type="button" className={styles.secondaryBtn} onClick={cancelServiceForm}>إلغاء</button>
                  </div>
                </div>
              )}
          </section>
        )}

        {/* --- Blog (via واجهات النظام) --- */}
        {activeTab === 'seo' && activeSeoInterface === 'blog' && hasPermission('blog.view') && (
          <section className={styles.section}>
            <button type="button" className={styles.secondaryBtn} onClick={backToSystemInterfacesHub} style={{ marginBottom: '1rem' }}>
              ← كل واجهات النظام
            </button>
            <h3 className={styles.sectionTitle}>إدارة المدونة</h3>
            <SeoPagePanel
              pageKey="blog"
              title="سيو صفحة المدونة"
              canEdit={hasPermission('blog.edit')}
            />
            <BlogSectionPanel canEdit={hasPermission('blog.edit')} />
            {!articleForm ? (
              <>
                {hasPermission('blog.add') && <button type="button" className={styles.addBtn} onClick={addArticle}>إضافة مقال</button>}
                <ul className={styles.list}>
                  {articles.map((a) => (
                    <li key={a.id} className={styles.listItem}>
                      <div className={styles.listItemContent}>
                        {a.image && <img src={a.image} alt="" className={styles.listThumb} />}
                        <div>
                          <strong>{a.title}</strong>
                          <span className={styles.meta}>{a.category} · {a.date}</span>
                        </div>
                      </div>
                      {(hasPermission('blog.edit') || hasPermission('blog.delete')) && (
                        <div className={styles.actions}>
                          {hasPermission('blog.edit') && <button type="button" className={styles.secondaryBtn} onClick={() => editArticle(a)}>تعديل</button>}
                          {hasPermission('blog.delete') && <button type="button" className={styles.dangerBtn} onClick={() => deleteArticle(a.id)}>حذف</button>}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <div className={styles.formCard}>
                <h4>{articleForm.id ? 'تعديل مقال' : 'إضافة مقال'}</h4>
                <label className={styles.field}>
                  <span>العنوان</span>
                  <input type="text" value={articleForm.title} onChange={(e) => setArticleForm((f) => ({ ...f, title: e.target.value }))} placeholder="عنوان المقال" />
                </label>
                <label className={styles.field}>
                  <span>التصنيف</span>
                  <input type="text" value={articleForm.category} onChange={(e) => setArticleForm((f) => ({ ...f, category: e.target.value }))} placeholder="التصنيف" />
                </label>
                <label className={styles.field}>
                  <span>التاريخ</span>
                  <input type="text" value={articleForm.date} onChange={(e) => setArticleForm((f) => ({ ...f, date: e.target.value }))} placeholder="التاريخ" />
                </label>
                <label className={styles.field}>
                  <span>المقتطف</span>
                  <textarea value={articleForm.snippet} onChange={(e) => setArticleForm((f) => ({ ...f, snippet: e.target.value }))} placeholder="نبذة" rows={3} />
                </label>
                <label className={styles.field}>
                  <span>المحتوى</span>
                  <textarea value={articleForm.content || ''} onChange={(e) => setArticleForm((f) => ({ ...f, content: e.target.value }))} placeholder="نص المقال" rows={8} />
                </label>
                <div className={styles.field}>
                  <span>الصورة</span>
                  <input type="file" accept="image/*" onChange={onArticleImageChange} />
                </div>
                <div className={styles.formActions}>
                  <button type="button" className={styles.submitBtn} onClick={saveArticle}>حفظ</button>
                  <button type="button" className={styles.secondaryBtn} onClick={cancelArticleForm}>إلغاء</button>
                </div>
              </div>
            )}
          </section>
        )}

        {/* --- Departments (Admin only) --- */}
        {activeTab === 'departments' && canManageDepartments && (
          <section className={styles.section}>
            <h3 className={styles.sectionTitle}>الأقسام</h3>
            {!departmentForm ? (
              <>
                {hasPermission('departments.add') && (
                  <button type="button" className={styles.addBtn} onClick={addDepartment}>إضافة قسم</button>
                )}
                <ul className={styles.list}>
                  {(departments || []).map((d) => (
                    <li key={d.id} className={styles.listItem}>
                      <span>
                        <strong>{d.name}</strong>
                        {d.supervisorName ? (
                          <span className={styles.meta} style={{ marginRight: 10 }}>
                            (المشرف: {d.supervisorName})
                          </span>
                        ) : null}
                      </span>
                      {(hasPermission('departments.edit') || hasPermission('departments.delete')) && (
                        <div className={styles.actions}>
                          {hasPermission('departments.edit') && (
                            <button type="button" className={styles.secondaryBtn} onClick={() => editDepartment(d)}>تعديل</button>
                          )}
                          {hasPermission('departments.delete') && (
                            <button type="button" className={styles.dangerBtn} onClick={() => deleteDepartment(d.id)}>حذف</button>
                          )}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <div className={styles.formCard}>
                <h4>{departmentForm.id ? 'تعديل القسم' : 'إضافة قسم'}</h4>
                <label className={styles.field}>
                  <span>اسم القسم</span>
                  <input type="text" value={departmentForm.name} onChange={(e) => setDepartmentForm((f) => ({ ...f, name: e.target.value }))} placeholder="اسم القسم" />
                </label>
                <label className={styles.field}>
                  <span>مشرف القسم</span>
                  <select
                    className={styles.select}
                    value={departmentForm.supervisorId || ''}
                    onChange={(e) => setDepartmentForm((f) => ({ ...f, supervisorId: e.target.value }))}
                  >
                    <option value="">اختر مشرفاً</option>
                    {supervisorOptions.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name || u.email || `#${u.id}`}
                        </option>
                      ))}
                  </select>
                </label>
                <div className={styles.formActions}>
                  <button type="button" className={styles.submitBtn} onClick={saveDepartment}>حفظ</button>
                  <button type="button" className={styles.secondaryBtn} onClick={cancelDepartmentForm}>إلغاء</button>
                </div>
              </div>
            )}
          </section>
        )}

        {/* --- Products (Admin only) --- */}
        {activeTab === 'products' && canManageProducts && (
          <section className={styles.section}>
            <h3 className={styles.sectionTitle}>المنتجات</h3>
            <input ref={productFileRef} type="file" accept="image/*" onChange={onProductImageChange} className={styles.hiddenInput} aria-hidden />
            {!productForm ? (
              <>
                {hasPermission('products.add') && (
                  <button type="button" className={styles.addBtn} onClick={addProduct}>إضافة منتج</button>
                )}
                <div className={styles.tableWrap}>
                  <table className={`${styles.table} ${styles.productsTable}`}>
                    <thead>
                      <tr>
                        <th>صورة</th>
                        <th>اسم المنتج</th>
                        <th>الكمية (المخزون)</th>
                        <th>الوصف</th>
                        <th>إجراءات</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(resources || []).map((p) => (
                        <tr
                          key={p.id}
                          className={selectedProductId === p.id ? styles.productRowSelected : ''}
                          onClick={() => setSelectedProductId(selectedProductId === p.id ? null : p.id)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => { if (e.key === 'Enter') setSelectedProductId(selectedProductId === p.id ? null : p.id); }}
                        >
                          <td>
                            {p.image
                              ? <img src={p.image} alt={p.name} style={{ width: 48, height: 48, objectFit: 'cover', borderRadius: 6 }} />
                              : <span className={styles.meta}>—</span>}
                          </td>
                          <td><strong>{p.name}</strong></td>
                          <td>{Math.max(1, parseInt(String(p.quantity ?? 1), 10) || 1)}</td>
                          <td><span className={styles.meta}>{(p.description || '').slice(0, 40)}{(p.description || '').length > 40 ? '…' : ''}</span></td>
                          <td onClick={(e) => e.stopPropagation()}>
                            {(hasPermission('products.edit') || hasPermission('products.delete')) && (
                              <div className={styles.actions}>
                                {hasPermission('products.edit') && (
                                  <button type="button" className={styles.secondaryBtn} onClick={() => editProduct(p)}>تعديل</button>
                                )}
                                {hasPermission('products.delete') && (
                                  <button type="button" className={styles.dangerBtn} onClick={() => deleteProduct(p.id)}>حذف</button>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <div className={styles.formCard}>
                <h4>{productForm.id ? 'تعديل المنتج' : 'إضافة منتج'}</h4>
                <label className={styles.field}>
                  <span>اسم المنتج</span>
                  <input type="text" value={productForm.name} onChange={(e) => setProductForm((f) => ({ ...f, name: e.target.value }))} placeholder="اسم المنتج" />
                </label>
                <label className={styles.field}>
                  <span>الكمية الإجمالية (المخزون)</span>
                  <input
                    type="number"
                    min={1}
                    step={1}
                    inputMode="numeric"
                    list={stockQtyDatalistId}
                    value={productForm.quantity ?? 1}
                    onChange={(e) => setProductForm((f) => ({ ...f, quantity: e.target.value }))}
                    onBlur={(e) => {
                      const v = Math.max(1, Math.min(99999, parseInt(e.target.value, 10) || 1));
                      setProductForm((f) => ({ ...f, quantity: String(v) }));
                    }}
                  />
                  <datalist id={stockQtyDatalistId}>
                    {Array.from({ length: 200 }, (_, i) => (
                      <option key={i + 1} value={i + 1} />
                    ))}
                  </datalist>
                </label>
                <label className={styles.field}>
                  <span>وصف المنتج</span>
                  <textarea rows={3} value={productForm.description || ''} onChange={(e) => setProductForm((f) => ({ ...f, description: e.target.value }))} placeholder="وصف المنتج..." className={styles.textarea} />
                </label>
                <div className={styles.field}>
                  <span>صورة المنتج</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginTop: '0.25rem' }}>
                    {productForm.image && <img src={productForm.image} alt="" style={{ width: 64, height: 64, objectFit: 'cover', borderRadius: 8 }} />}
                    <button type="button" className={styles.secondaryBtn} onClick={() => productFileRef.current?.click()}>
                      {productForm.image ? 'تغيير الصورة' : 'رفع صورة'}
                    </button>
                    {productForm.image && <button type="button" className={styles.dangerBtn} onClick={() => setProductForm((f) => ({ ...f, image: '' }))}>حذف</button>}
                  </div>
                </div>
                <div className={styles.formActions}>
                  <button type="button" className={styles.submitBtn} onClick={saveProduct}>حفظ</button>
                  <button type="button" className={styles.secondaryBtn} onClick={cancelProductForm}>إلغاء</button>
                </div>
              </div>
            )}
          </section>
        )}

        {/* --- Employees --- */}
        {activeTab === 'employees' && canManageUsers && (
          <section className={styles.section}>
            <h3 className={styles.sectionTitle}>الموظفين</h3>
            {!userForm ? (
              <>
                {hasPermission('users.add') && (
                  <button type="button" className={styles.addBtn} onClick={addUser}>إضافة موظف</button>
                )}
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>الاسم</th>
                        <th>البريد الإلكتروني</th>
                        <th>الدور</th>
                        <th>القسم</th>
                        <th>إجراءات</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(users || []).map((u) => (
                        <tr key={u.id}>
                          <td><strong>{u.name}</strong></td>
                          <td>{u.email || u.username || '—'}</td>
                          <td>{roleName(u.role)}</td>
                          <td>{u.departmentId ? deptName(u.departmentId) : '—'}</td>
                          <td>
                            {(hasPermission('users.edit') || hasPermission('users.delete')) && (
                              <div className={styles.actions}>
                                {hasPermission('users.edit') && (
                                  <button type="button" className={styles.secondaryBtn} onClick={() => editUser(u)}>تعديل</button>
                                )}
                                {hasPermission('users.delete') && (
                                  <button type="button" className={styles.dangerBtn} onClick={() => deleteUser(u.id)}>حذف</button>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <div className={styles.formCard}>
                <h4>{userForm.id ? 'تعديل موظف' : 'إضافة موظف'}</h4>
                <label className={styles.field}>
                  <span>البريد الإلكتروني (لتسجيل الدخول)</span>
                  <input
                    type="email"
                    value={userForm.email || ''}
                    onChange={(e) => {
                      setUserFormEmailError('');
                      setUserForm((f) => ({ ...f, email: e.target.value }));
                    }}
                    placeholder="example@email.com"
                    dir="ltr"
                    aria-invalid={userFormEmailError ? 'true' : undefined}
                  />
                  {userFormEmailError ? (
                    <p className={styles.profileError} style={{ marginTop: '0.4rem' }}>
                      {userFormEmailError}
                    </p>
                  ) : null}
                </label>
                <label className={styles.field}>
                  <span>كلمة السر {userForm.id ? '(اتركها فارغة للإبقاء على الحالية)' : ''}</span>
                  {userForm.id ? (
                    <span className={styles.fieldHintLight}>
                      لا تُعرض كلمة السر القديمة في الشاشة. فارغ = بدون تغيير؛ اكتب هنا فقط إن أردت كلمة جديدة.
                    </span>
                  ) : null}
                  <div className={styles.pwFieldWrap}>
                    <input
                      type={showEmployeePassword ? 'text' : 'password'}
                      className={styles.pwFieldInput}
                      value={userForm.password || ''}
                      onChange={(e) => setUserForm((f) => ({ ...f, password: e.target.value }))}
                      placeholder="كلمة السر"
                      autoComplete="new-password"
                    />
                    <button
                      type="button"
                      className={styles.pwFieldEye}
                      onClick={() => setShowEmployeePassword((v) => !v)}
                      aria-label={showEmployeePassword ? 'إخفاء كلمة السر' : 'إظهار كلمة السر'}
                    >
                      {showEmployeePassword ? 'إخفاء' : 'عرض'}
                    </button>
                  </div>
                </label>
                <label className={styles.field}>
                  <span>الاسم المعروض</span>
                  <input type="text" value={userForm.name} onChange={(e) => setUserForm((f) => ({ ...f, name: e.target.value }))} placeholder="الاسم" />
                </label>
                <label className={styles.field}>
                  <span>الدور</span>
                  <select
                    className={styles.select}
                    value={userForm.role ?? employeeRoleId ?? ''}
                    onChange={(e) => setUserForm((f) => ({ ...f, role: e.target.value }))}
                  >
                    {visibleRoles.map((r) => (
                      <option key={r.id} value={r.id}>{r.display_name_ar || r.description || r.name}</option>
                    ))}
                  </select>
                </label>
                <label className={styles.field}>
                  <span>القسم</span>
                  <select
                    className={styles.select}
                    value={userForm.departmentId || ''}
                    onChange={(e) => setUserForm((f) => ({ ...f, departmentId: e.target.value || null }))}
                  >
                    <option value="">بدون قسم</option>
                    {(departments || []).map((d) => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                </label>
                <div className={styles.formActions}>
                  <button type="button" className={styles.submitBtn} onClick={saveUser}>حفظ</button>
                  <button type="button" className={styles.secondaryBtn} onClick={cancelUserForm}>إلغاء</button>
                </div>
              </div>
            )}
          </section>
        )}

        {/* --- الأدوار: لمن عنده صلاحية permissions.edit --- */}
        {activeTab === 'roles' && hasPermission('permissions.edit') && (
          <section className={styles.section}>
            <h3 className={styles.sectionTitle}>الأدوار</h3>
            <p className={styles.sectionHint}>أضف أدواراً جديدة وحدد صلاحيات كل دور. التغييرات تُحفظ فوراً.</p>

            {/* قائمة الأدوار */}
            {!roleForm ? (
              <>
                <button type="button" className={styles.addBtn} onClick={addRole}>إضافة دور جديد</button>
                <ul className={styles.list}>
                  {visibleRoles.map((r) => (
                    <li key={r.id} className={styles.listItem}>
                      <div>
                        <strong>{r.display_name_ar || r.description || r.name}</strong>
                        {(r.description || r.name) && (r.display_name_ar || r.description) !== r.name && <p className={styles.meta} style={{ margin: '0.15rem 0 0' }}>{r.name}</p>}
                      </div>
                      <div className={styles.actions}>
                        <button
                          type="button"
                          className={sameRoleId(permissionsPanel, r.id) ? styles.submitBtn : styles.secondaryBtn}
                          onClick={() => setPermissionsPanel((prev) => (sameRoleId(prev, r.id) ? null : r.id))}
                        >
                          {sameRoleId(permissionsPanel, r.id) ? 'إغلاق الصلاحيات' : 'إدارة الصلاحيات'}
                        </button>
                        <button type="button" className={styles.secondaryBtn} onClick={() => { setPermissionsPanel(null); editRoleName(r); }}>تعديل</button>
                        <button type="button" className={styles.dangerBtn} onClick={() => deleteRole(r.id)}>حذف</button>
                      </div>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <div className={styles.formCard}>
                <h4>{roleForm.id ? 'تعديل الدور' : 'إضافة دور جديد'}</h4>
                <label className={styles.field}>
                  <span>اسم الدور</span>
                  <input type="text" value={roleForm.name} onChange={(e) => setRoleForm((f) => ({ ...f, name: e.target.value }))} placeholder="مثال: مدير فرع" />
                </label>
                <label className={styles.field}>
                  <span>وصف الدور (اختياري)</span>
                  <input type="text" value={roleForm.description || ''} onChange={(e) => setRoleForm((f) => ({ ...f, description: e.target.value }))} placeholder="مثال: مسؤول عن إدارة الفروع الإقليمية" />
                </label>
                <div className={styles.formActions}>
                  <button type="button" className={styles.submitBtn} onClick={saveRole}>حفظ</button>
                  <button type="button" className={styles.secondaryBtn} onClick={cancelRoleForm}>إلغاء</button>
                </div>
              </div>
            )}

            {/* لوحة إدارة الصلاحيات — تظهر عند الضغط على "إدارة الصلاحيات" */}
            {permissionsPanel && !roleForm && (() => {
              const editedRole = (roles || []).find((r) => sameRoleId(r.id, permissionsPanel));
              if (!editedRole) return null;
              return (
                <div className={styles.permissionsPanel}>
                  <h4 className={styles.permissionsPanelTitle}>صلاحيات دور: {editedRole.display_name_ar || editedRole.description || editedRole.name}</h4>
                  {/^\d+$/.test(String(editedRole.id)) && (
                    <div className={styles.formActions} style={{ marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                      <button type="button" className={styles.submitBtn} onClick={() => saveRolePermissions(editedRole.id)}>حفظ الصلاحيات</button>
                      {rolePermissionsMsg && <span className={styles.successMsg} style={{ margin: 0 }}>{rolePermissionsMsg}</span>}
                    </div>
                  )}
                  {PERMISSION_GROUPS.map((group) => {
                    const allOn = group.keys.every((k) => editedRole.permissions[k]);
                    const allOff = group.keys.every((k) => !editedRole.permissions[k]);
                    return (
                      <div key={group.label} className={styles.permGroup}>
                        <div className={styles.permGroupHeader}>
                          <span className={styles.permGroupLabel}>{group.label}</span>
                          <div style={{ display: 'flex', gap: '0.4rem' }}>
                            <button type="button" className={styles.permBulkBtn} disabled={allOn} onClick={() => setAllGroupPermissions(permissionsPanel, group.keys, true)}>تفعيل الكل</button>
                            <button type="button" className={styles.permBulkBtn} disabled={allOff} onClick={() => setAllGroupPermissions(permissionsPanel, group.keys, false)}>إيقاف الكل</button>
                          </div>
                        </div>
                        <div className={styles.permList}>
                          {group.keys.map((key) => {
                            const isOn = Boolean(editedRole.permissions[key]);
                            return (
                              <div
                                key={key}
                                className={`${styles.permRow} ${isOn ? styles.permRowOn : ''}`}
                                onClick={() => toggleRolePermission(permissionsPanel, key)}
                              >
                                <span className={styles.permLabel}>{ALL_PERMISSIONS[key]}</span>
                                <div className={`${styles.permToggle} ${isOn ? styles.permToggleOn : ''}`}>
                                  <div className={styles.permToggleThumb} />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </section>
        )}

        {/* ── الملف الشخصي ── */}
        {activeTab === 'profile' && profileForm && (
          <div className={styles.profilePage}>
            {/* رأس الصفحة */}
            <div className={styles.profileHeader}>
              <div className={styles.profileAvatar}>
                {(profileForm.name || user?.name || '؟').charAt(0)}
              </div>
              <div>
                <div className={styles.profileHeaderName}>{user?.name}</div>
                <div className={styles.profileHeaderRole}>{roleName(user?.role)}</div>
              </div>
            </div>

            {/* بطاقة: المعلومات الشخصية */}
            <div className={styles.profileCard}>
              <h3 className={styles.profileCardTitle}>المعلومات الشخصية</h3>

              <div className={styles.profileGrid}>
                <div className={styles.profileField}>
                  <label className={styles.profileLabel}>الاسم الكامل</label>
                  <input
                    className={styles.profileInput}
                    value={profileForm.name}
                    onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                    placeholder="أدخل اسمك الكامل"
                  />
                </div>

                <div className={styles.profileField}>
                  <label className={styles.profileLabel}>رقم الجوال</label>
                  <input
                    className={styles.profileInput}
                    type="tel"
                    value={profileForm.mobile}
                    onChange={(e) => setProfileForm({ ...profileForm, mobile: e.target.value })}
                    placeholder="05xxxxxxxx"
                    dir="ltr"
                  />
                </div>

                <div className={styles.profileField}>
                  <label className={styles.profileLabel}>البريد الإلكتروني</label>
                  <input
                    className={styles.profileInput}
                    type="email"
                    value={profileForm.email}
                    onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                    placeholder="example@email.com"
                    dir="ltr"
                  />
                </div>
              </div>

              {profileMsg && (
                <p className={profileMsg.startsWith('✓') ? styles.profileSuccess : styles.profileError}>
                  {profileMsg}
                </p>
              )}

              <div className={styles.profileActions}>
                <button className={styles.primaryBtn} onClick={saveProfileInfo}>حفظ المعلومات</button>
              </div>
            </div>

            <GoogleCalendarConnect
              isSuperAdmin={isSuperAdmin || role === 'super_admin'}
              onConnectedChange={setGoogleCalendarConnected}
            />

            {/* بطاقة: تغيير كلمة المرور */}
            <div className={styles.profileCard}>
              <h3 className={styles.profileCardTitle}>
                {pwRecoveryMode ? 'استعادة كلمة المرور عبر البريد' : 'تغيير كلمة المرور'}
              </h3>

              {!pwRecoveryMode ? (
                <>
                  <div className={styles.profilePasswordFields}>
                    <div className={styles.profileField}>
                      <label className={styles.profileLabel}>كلمة المرور الحالية</label>
                      <input
                        className={styles.profileInput}
                        type="password"
                        value={pwForm.current}
                        onChange={(e) => setPwForm({ ...pwForm, current: e.target.value })}
                        placeholder="••••••••"
                        dir="ltr"
                      />
                    </div>

                    <div className={styles.profileField}>
                      <label className={styles.profileLabel}>كلمة المرور الجديدة</label>
                      <input
                        className={styles.profileInput}
                        type="password"
                        value={pwForm.next}
                        onChange={(e) => setPwForm({ ...pwForm, next: e.target.value })}
                        placeholder="8 أحرف على الأقل"
                        dir="ltr"
                      />
                    </div>

                    <div className={styles.profileField}>
                      <label className={styles.profileLabel}>تأكيد كلمة المرور الجديدة</label>
                      <input
                        className={styles.profileInput}
                        type="password"
                        value={pwForm.confirm}
                        onChange={(e) => setPwForm({ ...pwForm, confirm: e.target.value })}
                        placeholder="أعد كتابة كلمة المرور"
                        dir="ltr"
                      />
                    </div>
                  </div>

                  {pwMsg && (
                    <p className={pwMsg.startsWith('✓') ? styles.profileSuccess : styles.profileError}>
                      {pwMsg}
                    </p>
                  )}

                  <div className={styles.profileActions}>
                    <button type="button" className={styles.primaryBtn} onClick={saveNewPassword}>تغيير كلمة المرور</button>
                  </div>
                </>
              ) : (
                <>
                  {pwRecoveryStep === 'email' && (
                    <div className={styles.profilePasswordFields}>
                      <p className={styles.profileRecoveryHint}>
                        أدخل بريدك وسنرسل لك رمزاً مكوّناً من 4 أرقام.
                      </p>
                      <div className={styles.profileField}>
                        <label className={styles.profileLabel}>البريد الإلكتروني</label>
                        <input
                          className={styles.profileInput}
                          type="email"
                          value={pwRecoveryEmail}
                          onChange={(e) => setPwRecoveryEmail(e.target.value)}
                          placeholder="example@email.com"
                          dir="ltr"
                        />
                      </div>
                      <div className={styles.profileActions}>
                        <button type="button" className={styles.secondaryBtn} onClick={cancelPasswordRecovery}>إلغاء</button>
                        <button type="button" className={styles.primaryBtn} onClick={handlePwRecoverySendCode} disabled={pwRecoveryLoading}>
                          إرسال الرمز
                        </button>
                      </div>
                    </div>
                  )}

                  {pwRecoveryStep === 'code' && (
                    <div className={styles.profilePasswordFields}>
                      <p className={styles.profileRecoveryHint}>
                        تم إرسال رمز إلى <strong dir="ltr">{pwRecoveryEmail}</strong>
                      </p>
                      <div className={styles.profileCodeInputs}>
                        {pwRecoveryCode.map((digit, idx) => (
                          <input
                            key={idx}
                            ref={pwRecoveryCodeRefs[idx]}
                            type="text"
                            inputMode="numeric"
                            maxLength={1}
                            className={styles.profileCodeBox}
                            value={digit}
                            onChange={(e) => handlePwRecoveryCodeInput(idx, e.target.value)}
                            dir="ltr"
                          />
                        ))}
                      </div>
                      <div className={styles.profileActions}>
                        <button type="button" className={styles.secondaryBtn} onClick={() => setPwRecoveryStep('email')}>← رجوع</button>
                        <button type="button" className={styles.primaryBtn} onClick={handlePwRecoveryVerifyCode} disabled={pwRecoveryLoading}>
                          تأكيد الرمز
                        </button>
                      </div>
                      <button
                        type="button"
                        className={`${styles.profileResendBtn} ${pwRecoveryTimer > 0 ? styles.profileResendDisabled : ''}`}
                        onClick={() => { if (pwRecoveryTimer <= 0) handlePwRecoverySendCode(); }}
                        disabled={pwRecoveryTimer > 0}
                      >
                        {pwRecoveryTimer > 0 ? `إعادة الإرسال بعد ${pwRecoveryTimer}ث` : 'إعادة إرسال الرمز'}
                      </button>
                    </div>
                  )}

                  {pwRecoveryStep === 'reset' && (
                    <form className={styles.profilePasswordFields} onSubmit={handlePwRecoveryReset}>
                      <p className={styles.profileRecoveryHint}>
                        لديك دقيقتان لحفظ كلمة المرور الجديدة بعد تأكيد الرمز.
                      </p>
                      <div className={styles.profileField}>
                        <label className={styles.profileLabel}>كلمة المرور الجديدة</label>
                        <input
                          className={styles.profileInput}
                          type="password"
                          value={pwRecoveryNew}
                          onChange={(e) => setPwRecoveryNew(e.target.value)}
                          placeholder="8 أحرف على الأقل"
                          dir="ltr"
                          autoComplete="new-password"
                        />
                      </div>
                      <div className={styles.profileField}>
                        <label className={styles.profileLabel}>تأكيد كلمة المرور الجديدة</label>
                        <input
                          className={styles.profileInput}
                          type="password"
                          value={pwRecoveryConfirm}
                          onChange={(e) => setPwRecoveryConfirm(e.target.value)}
                          placeholder="أعد كتابة كلمة المرور"
                          dir="ltr"
                          autoComplete="new-password"
                        />
                      </div>
                      <div className={styles.profileActions}>
                        <button type="button" className={styles.secondaryBtn} onClick={() => setPwRecoveryStep('code')}>← رجوع</button>
                        <button type="submit" className={styles.primaryBtn} disabled={pwRecoveryLoading}>
                          حفظ كلمة المرور
                        </button>
                      </div>
                    </form>
                  )}

                  {pwMsg && (
                    <p className={pwMsg.startsWith('✓') ? styles.profileSuccess : styles.profileError}>
                      {pwMsg}
                    </p>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </main>
      </div>

      {crowdsBookingId && (
        <CrowdsModal
          bookingId={crowdsBookingId}
          bookingName={(bookings || []).find((b) => String(b.id) === String(crowdsBookingId))?.name || selectedBooking?.name || ''}
          onClose={() => setCrowdsBookingId(null)}
          adminTheme
        />
      )}

      {approvalPledgeBookingId && (
        <div
          className={styles.pledgeOverlay}
          role="dialog"
          aria-modal="true"
          aria-labelledby="approval-pledge-title"
          onMouseDown={(e) => e.target === e.currentTarget && closeApprovalPledgeDialog()}
        >
          <div className={styles.pledgeDialog}>
            <h4 id="approval-pledge-title" className={styles.pledgeDialogTitle}>
              تأكيد الاعتماد واستلام الموارد
            </h4>
            <p className={styles.pledgeDialogHint}>
              قبل اعتماد المشروع كمكتمل، يرجى التأكد من استلام الموارد ومراجعتها:
            </p>
            <p className={styles.pledgeDialogText}>{BOOKING_APPROVAL_PLEDGE_TEXT}</p>
            <label className={styles.acknowledgeCheck}>
              <input
                type="checkbox"
                checked={approvalPledgeAccepted}
                onChange={(e) => setApprovalPledgeAccepted(e.target.checked)}
              />
              <span>أقر باستلام الموارد والتحقق منها، وأوافق على إرجاعها للمخزون</span>
            </label>
            <div className={styles.pledgeDialogActions}>
              <button type="button" className={styles.secondaryBtn} onClick={closeApprovalPledgeDialog}>
                إلغاء
              </button>
              <button
                type="button"
                className={styles.resolveBtn}
                disabled={!approvalPledgeAccepted}
                onClick={confirmApprovalPledge}
              >
                تأكيد — اعتماد
              </button>
            </div>
          </div>
        </div>
      )}

      {approvalSuccessBookingId && (
        <div
          className={styles.pledgeOverlay}
          role="dialog"
          aria-modal="true"
          aria-labelledby="approval-success-title"
          onMouseDown={(e) => e.target === e.currentTarget && setApprovalSuccessBookingId(null)}
        >
          <div className={`${styles.pledgeDialog} ${styles.pledgeDialogSuccess}`}>
            <h4 id="approval-success-title" className={styles.pledgeDialogTitle}>
              تم الاعتماد بنجاح
            </h4>
            <p className={styles.pledgeSuccessText}>
              تم اعتماد المشروع كمكتمل، وتم إرجاع جميع الأدوات والمعدات والمنتجات إلى المخزون.
              أصبحت متاحة الآن للحجز من قبل الفريق.
            </p>
            <div className={styles.pledgeDialogActions}>
              <button
                type="button"
                className={styles.resolveBtn}
                onClick={() => setApprovalSuccessBookingId(null)}
              >
                حسناً
              </button>
            </div>
          </div>
        </div>
      )}

      {completionPledgeBookingId && (
        <div
          className={styles.pledgeOverlay}
          role="dialog"
          aria-modal="true"
          aria-labelledby="completion-pledge-title"
          onMouseDown={(e) => e.target === e.currentTarget && closeCompletionPledgeDialog()}
        >
          <div className={styles.pledgeDialog}>
            <h4 id="completion-pledge-title" className={styles.pledgeDialogTitle}>
              تعهد إتمام المشروع
            </h4>
            <p className={styles.pledgeDialogHint}>
              قبل إرسال المشروع للمراجعة، يرجى قراءة التعهد التالي والموافقة عليه:
            </p>
            <p className={styles.pledgeDialogText}>{BOOKING_COMPLETION_PLEDGE_TEXT}</p>
            <label className={styles.acknowledgeCheck}>
              <input
                type="checkbox"
                checked={completionPledgeAccepted}
                onChange={(e) => setCompletionPledgeAccepted(e.target.checked)}
              />
              <span>أقر بصحة ما ورد أعلاه وأتحمل مسؤوليته</span>
            </label>
            <div className={styles.pledgeDialogActions}>
              <button type="button" className={styles.secondaryBtn} onClick={closeCompletionPledgeDialog}>
                إلغاء
              </button>
              <button
                type="button"
                className={styles.resolveBtn}
                disabled={!completionPledgeAccepted}
                onClick={confirmCompletionPledge}
              >
                تأكيد — تم الانتهاء
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
