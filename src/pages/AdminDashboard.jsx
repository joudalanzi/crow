import React, { useState, useRef, useEffect, useLayoutEffect, useId } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useAppData, mapApiComment, mapApiSupportRequest } from '../context/AppDataContext';
import { compressAndReadAsDataUrl } from '../utils/imageStorage';
import { TASK_STATUS, TASK_STATUS_LABELS, TASK_STATUS_NEXT, ROLE_LABELS, ALL_PERMISSIONS, PERMISSION_GROUPS } from '../constants/roles';
import { adminApi, employeeApi, supervisorApi, superAdminApi, getToken } from '../utils/api';
import styles from './AdminDashboard.module.css';

// --- المشاريع = قائمة الحجوزات (بدون قسم المهام المنفصل).
function getTabs(role, permissions = {}) {
  const has = (key) => Boolean(permissions[key]);
  const tabs = [{ id: 'profile', label: 'الملف الشخصي' }];
  if (has('bookings.view') || has('bookings.viewAssigned')) {
    tabs.push({
      id: 'projects',
      label: has('bookings.view') ? 'المشاريع' : 'باقي المشاريع',
    });
  }
  if (has('services.view'))    tabs.push({ id: 'services', label: 'إدارة الفعاليات والخدمات' });
  if (has('blog.view'))        tabs.push({ id: 'blog',     label: 'إدارة المدونة' });
  if (has('departments.view')) tabs.push({ id: 'departments', label: 'الأقسام' });
  if (has('products.view'))    tabs.push({ id: 'products',    label: 'المنتجات' });
  if (has('users.view'))       tabs.push({ id: 'employees',   label: 'الموظفين' });
  // تبويب الأدوار: من يملك permissions.edit (الباكند يسمح بسوبر أدمن أو من لهم هذه الصلاحية)
  if (has('permissions.edit')) {
    tabs.push({ id: 'roles', label: 'الأدوار' });
  }
  return tabs;
}

const STATUS_OPTIONS_BOOKING = [
  { value: 'pending', label: 'قيد المراجعة' },
  { value: 'confirmed', label: 'مؤكد' },
  { value: 'cancelled', label: 'ملغي' },
];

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
    roles = [],
    setRoles,
    refreshFromAPI,
  } = useAppData();
  const navigate = useNavigate();
  const tabs = getTabs(role, user?.permissions || {});
  const seesOnlyAssignedBookings =
    (hasPermission('bookings.view') || hasPermission('bookings.viewAssigned')) &&
    !hasPermission('users.view') &&
    !hasPermission('bookings.edit');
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
  const [selectedBookingId, setSelectedBookingId] = useState(null);
  const [taskForm, setTaskForm] = useState(null);
  const [bookingForm, setBookingForm] = useState(null);
  const [serviceForm, setServiceForm] = useState(null);
  const [articleForm, setArticleForm] = useState(null);
  const [departmentForm, setDepartmentForm] = useState(null);
  const [productForm, setProductForm] = useState(null);
  const [selectedProductId, setSelectedProductId] = useState(null);
  const [userForm, setUserForm] = useState(null);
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
  const [replaceAttachmentLoadingKey, setReplaceAttachmentLoadingKey] = useState(null);
  const [superAdminResolutionTexts, setSuperAdminResolutionTexts] = useState({});
  const [taskEmployeeSearch, setTaskEmployeeSearch] = useState('');
  const [taskEmployeeDropdownOpen, setTaskEmployeeDropdownOpen] = useState(false);
  const serviceFileRef = useRef(null);
  const articleFileRef = useRef(null);
  const virtualEventFileRef = useRef(null);
  const productFileRef = useRef(null);
  const stockQtyDatalistId = useId().replace(/:/g, '_');

  // إذا كان التبويب الحالي غير موجود في القائمة (مثلاً إلغاء صلاحية المشاريع)، انتقل لأول تبويب — قبل الرسم لتفادي وميض محتوى غير مسموح
  useLayoutEffect(() => {
    const tabIds = tabs.map((t) => t.id);
    if (tabIds.length && !tabIds.includes(activeTab)) {
      setActiveTab(tabIds[0]);
    }
  }, [tabs, activeTab]);

  // تحديث الصلاحيات من الأدوار المخزّنة + جلب البيانات من API (لمن لديه صلاحية عرض الحجوزات)
  useEffect(() => {
    refreshPermissions();
    // انتظر حتى تكون بيانات المستخدم جاهزة (تجنب تشغيلها قبل تحميل الجلسة)
    // ثم اجلب الداتا. refreshFromAPI داخله يتحقق من الصلاحيات لكل endpoint.
    if (refreshFromAPI && user) {
      refreshFromAPI();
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
      setProfileForm({ name: user.name || '', mobile: user.mobile || '', email: user.email || '' });
      setProfileMsg('');
      setPwForm({ current: '', next: '', confirm: '' });
      setPwMsg('');
    }
  }, [activeTab, user]);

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

  const employees = (users || []).filter((u) => u.role === 'employee');
  const getEmployeesByDepartment = (deptId) =>
    !deptId ? [] : employees.filter((e) => e.departmentId === deptId);

  // قائمة المشاريع: للموظف يُفلترها الباكند (حجوزات فيها مهمة له). للمدير/المشرف كل الحجوزات.
  const visibleBookings = bookings || [];
  const selectedBooking = selectedBookingId ? (bookings || []).find((b) => b.id == selectedBookingId) : null;
  const linkedTask = selectedBookingId
    ? (tasks || []).find((t) => String(t.bookingId) === String(selectedBookingId))
    : null;
  const taskDetailComments = linkedTask ? (taskComments || []).filter((c) => c.taskId === linkedTask.id && c.isPrivate) : [];
  const taskDetailSupportRequests = linkedTask ? (supportRequests || []).filter((r) => r.taskId === linkedTask.id) : [];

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
      status: TASK_STATUS.PENDING,
      bookingId: forBookingId || null,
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
    setTaskForm({
      ...t,
      departmentIds: Array.isArray(t.departmentIds) ? t.departmentIds : (t.departmentId ? [String(t.departmentId)] : []),
      assignedEmployeeIds: Array.isArray(t.assignedEmployeeIds) ? t.assignedEmployeeIds : (t.assignedEmployeeId ? [String(t.assignedEmployeeId)] : []),
      ...fromBooking,
      updatedAt: new Date().toISOString(),
    });
  };
  const cancelTaskForm = () => setTaskForm(null);
  const saveTask = async () => {
    if (!taskForm?.name?.trim()) return;
    const employeeIds = Array.isArray(taskForm.assignedEmployeeIds) ? taskForm.assignedEmployeeIds.filter((x) => /^\d+$/.test(String(x))) : [];
    const primaryEmployeeId =
      employeeIds.length > 0
        ? Number(employeeIds[0])
        : (taskForm.assignedEmployeeId && /^\d+$/.test(String(taskForm.assignedEmployeeId)) ? Number(taskForm.assignedEmployeeId) : null);
    const apiPayload = {
      name: taskForm.name.trim(),
      description: taskForm.description?.trim() || null,
      status: taskForm.status || 'pending',
      booking_id: taskForm.bookingId && /^\d+$/.test(String(taskForm.bookingId)) ? Number(taskForm.bookingId) : null,
      project_id: !taskForm.bookingId && taskForm.projectId && /^\d+$/.test(String(taskForm.projectId)) ? Number(taskForm.projectId) : null,
      employee_id: primaryEmployeeId,
      employee_ids: employeeIds.map((x) => Number(x)),
      start_date: taskForm.startDate || null,
      end_date: taskForm.endDate || null,
      time: taskForm.time?.trim() || null,
    };
    const isDbId = taskForm.id && /^\d+$/.test(String(taskForm.id));
    try {
      if (isDbId) {
        const updated = await adminApi.updateTask(taskForm.id, apiPayload);
        const mappedEmployeeIds = Array.isArray(updated?.employees) ? updated.employees.map((e) => String(e.id)) : [];
        const mapped = { id: String(updated.id), name: updated.name, description: updated.description || '', bookingId: updated.booking_id != null ? String(updated.booking_id) : (updated.project_id != null ? String(updated.project_id) : null), departmentId: null, assignedEmployeeId: updated.employee_id != null ? String(updated.employee_id) : null, assignedEmployeeIds: mappedEmployeeIds, startDate: toDateOnly(updated.start_date) || '', endDate: toDateOnly(updated.end_date) || '', time: updated.time || '', status: updated.status || 'pending', createdAt: updated.created_at, updatedAt: updated.updated_at };
        setTasks((prev) => prev.map((x) => (x.id === taskForm.id ? mapped : x)));
      } else {
        const created = await adminApi.createTask(apiPayload);
        const mappedEmployeeIds = Array.isArray(created?.employees) ? created.employees.map((e) => String(e.id)) : [];
        const mapped = { id: String(created.id), name: created.name, description: created.description || '', bookingId: created.booking_id != null ? String(created.booking_id) : (created.project_id != null ? String(created.project_id) : null), departmentId: null, assignedEmployeeId: created.employee_id != null ? String(created.employee_id) : null, assignedEmployeeIds: mappedEmployeeIds, startDate: toDateOnly(created.start_date) || '', endDate: toDateOnly(created.end_date) || '', time: created.time || '', status: created.status || 'pending', createdAt: created.created_at, updatedAt: created.updated_at };
        setTasks((prev) => [...prev, mapped]);
      }
      setTaskForm(null);
    } catch (err) {
      alertFromResponse(err, 'فشل حفظ المهمة');
    }
  };
  const updateTaskStatus = async (taskId, status) => {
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
    const existing = (productSelections || []).find((s) => s.taskId === taskId && s.productId === productId);
    if (status === 'booked_this_date' && !existing) return;
    if (existing) {
      setProductSelections((prev) => prev.filter((s) => !(s.taskId === taskId && s.productId === productId)));
      const bookingId = existing.id && /^\d+$/.test(String(existing.id)) ? Number(existing.id) : null;
      if (bookingId != null) {
        adminApi.deleteProductBooking(bookingId).catch(() => {});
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
          },
        ]);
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
        setTaskComments((prev) => [
          ...prev.filter((c) => !(c.taskId === currentTaskIdForComment && c.userId === user.id)),
          mapped,
        ]);
        setPrivateComment('');
        setPrivateCommentFiles([]);
        if (privateCommentFileRef.current) privateCommentFileRef.current.value = '';
      } catch (err) {
        alertFromResponse(err, 'فشل حفظ الملاحظة');
      }
      return;
    }
    setTaskComments((prev) => [
      ...prev.filter((c) => !(c.taskId === currentTaskIdForComment && c.userId === user.id)),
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
      await refreshFromAPI?.();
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
      await refreshFromAPI?.();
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
      await refreshFromAPI?.();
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
      await refreshFromAPI?.();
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
      await refreshFromAPI?.();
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
      await refreshFromAPI?.();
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
      await refreshFromAPI?.();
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
      await refreshFromAPI?.();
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
      await refreshFromAPI?.();
    } catch (err) {
      alertFromResponse(err, 'تعذّر إغلاق الطلب');
    }
  };

  // Bookings
  const updateBookingStatus = async (id, status) => {
    setBookings((prev) => prev.map((b) => (b.id === id ? { ...b, status } : b)));
    try {
      await adminApi.updateBooking(id, { status });
    } catch (err) {
      alertApiError(err, 'فشل تحديث حالة المشروع');
    }
  };
  const addBooking = () => {
    setBookingForm({ id: null, name: '', mobile: '', email: '', subject: '', dateFrom: '', dateTo: '', time: '', status: 'pending', message: '', type: '' });
    setSelectedBookingId(null);
  };
  const editBooking = (b) => {
    setBookingForm({ ...b, type: b.type || inferBookingType(b.subject) });
    setActiveTab('projects');
    setSelectedBookingId(null);
  };
  const cancelBookingForm = () => setBookingForm(null);
  const saveBooking = async () => {
    // حقل واحد للتواصل: إما بريد أو جوال — نرسل القيمة للحقل المناسب فقط
    const contact = (bookingForm?.mobile || bookingForm?.email || '').trim();
    const hasContact = !!contact;
    if (!bookingForm?.name?.trim() || !hasContact) return;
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
      status:         bookingForm.status || 'pending',
    };
    if (bookingForm.id) {
      // تعديل
      setBookings((prev) => prev.map((x) => (x.id === bookingForm.id ? { ...bookingForm } : x)));
      try {
        await adminApi.updateBooking(bookingForm.id, apiPayload);
      } catch (err) {
        alertApiError(err, 'فشل تحديث المشروع');
        return;
      }
    } else {
      // إضافة جديد
      let newId = String(Date.now());
      try {
        const created = await adminApi.createBooking(apiPayload);
        newId = String(created?.id ?? created?.data?.id ?? newId);
      } catch (err) {
        if (silenceClientError(err)) return;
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
      }
      const newBooking = { ...bookingForm, id: newId, date: `${bookingForm.dateFrom} إلى ${bookingForm.dateTo || bookingForm.dateFrom}` };
      setBookings((prev) => [newBooking, ...prev]);
    }
    setBookingForm(null);
  };
  const deleteBooking = async (id) => {
    if (!window.confirm('هل أنت متأكد من حذف هذا المشروع؟')) return;
    setBookings((prev) => prev.filter((b) => b.id !== id));
    setBookingForm((f) => (f?.id === id ? null : f));
    try {
      await adminApi.deleteBooking(id);
    } catch (err) {
      alertApiError(err, 'فشل حذف المشروع');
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
  const addDepartment = () => setDepartmentForm({ id: null, name: '' });
  const editDepartment = (d) => setDepartmentForm({ ...d });
  const cancelDepartmentForm = () => setDepartmentForm(null);
  const saveDepartment = async () => {
    if (!departmentForm?.name?.trim()) return;
    if (departmentForm.id) {
      setDepartments((prev) => prev.map((x) => (x.id === departmentForm.id ? { ...x, name: departmentForm.name } : x)));
      try {
        await adminApi.updateDepartment(departmentForm.id, { name: departmentForm.name });
      } catch (err) {
        alertApiError(err, 'فشل حفظ القسم');
        return;
      }
    } else {
      let newId = 'dept-' + Date.now();
      try {
        const created = await adminApi.createDepartment({ name: departmentForm.name });
        newId = String(created?.id || newId);
      } catch (err) {
        alertApiError(err, 'فشل إضافة القسم');
        return;
      }
      setDepartments((prev) => [...prev, { id: newId, name: departmentForm.name }]);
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
  const addProduct = () => setProductForm({ id: null, name: '', description: '', image: '', departmentId: '', quantity: 1, usageCap: {} });
  const editProduct = (p) => {
    setSelectedProductId(null);
    const q = Math.max(1, parseInt(String(p.quantity ?? 1), 10) || 1);
    setProductForm({ ...p, description: p.description || '', image: p.image || '', departmentId: p.departmentId || '', quantity: q, usageCap: p.usageCap || {} });
  };
  const cancelProductForm = () => { setProductForm(null); setSelectedProductId(null); };
  const saveProduct = async () => {
    if (!productForm?.name?.trim()) return;
    const qty = Math.max(1, parseInt(String(productForm.quantity), 10) || 1);
    const frontPayload = {
      name: productForm.name,
      description: productForm.description || '',
      image: productForm.image || '',
      departmentId: productForm.departmentId || null,
      quantity: qty,
      usageCap: productForm.usageCap || {},
    };
    const apiPayload = {
      name: productForm.name,
      description: productForm.description || '',
      image: productForm.image || '',
      category: 'general',
      quantity: qty,
      department_id: productForm.departmentId || null,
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
    setUserForm({ id: null, email: '', password: '', role: employeeRoleId ?? '', name: '', departmentId: '', mobile: '' });
  };
  const editUser = (u) => {
    setShowEmployeePassword(false);
    const roleId = (roles || []).find((r) => String(r.name) === String(u.role) || String(r.id) === String(u.role))?.id ?? u.role;
    setUserForm({ ...u, password: '', role: roleId, departmentId: u.departmentId ?? '' });
  };
  const cancelUserForm = () => {
    setShowEmployeePassword(false);
    setUserForm(null);
  };
  const firstFieldError = (errors, key) => {
    const v = errors?.[key];
    if (typeof v === 'string') return v;
    if (Array.isArray(v) && v.length) return v[0];
    return '';
  };
  /** رسالة Laravel لقاعدة unique على البريد (en) أو ترجمات شائعة — بدون مطابقة عريضة قد تُخطئ */
  const isEmailUniqueTakenMessage = (text) =>
    typeof text === 'string' &&
    (/already been taken/i.test(text) ||
      /مُستخدمة من قبل|مستخدمة من قبل|مسجل مسبقاً|مسجّل مسبقاً|من قِبل مستخدم آخر/i.test(text));
  const saveUser = async () => {
    if (!userForm?.email?.trim() || !userForm?.name?.trim()) return;
    // التحقق من كلمة المرور عند الإنشاء
    if (!userForm.id) {
      if (!userForm.password?.trim()) { alert('كلمة المرور مطلوبة'); return; }
      if (userForm.password.trim().length < 6) { alert('كلمة المرور يجب أن تكون 6 أحرف على الأقل'); return; }
    }
    if (userForm.password && userForm.password.trim().length > 0 && userForm.password.trim().length < 6) {
      alert('كلمة المرور يجب أن تكون 6 أحرف على الأقل'); return;
    }
    const emailTrim = userForm.email.trim().toLowerCase();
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
          alert(
            isEmailUniqueTakenMessage(msg)
              ? 'هذا البريد مسجّل بالفعل لموظف آخر. تحقق من قائمة الموظفين.'
              : 'خطأ: ' + msg,
          );
          return;
        }
      }
      if (userForm.role) {
        try {
          await adminApi.updateUserRole(userForm.id, userForm.role);
        } catch (roleErr) {
          if (!silenceClientError(roleErr)) {
            alert(getApiError(roleErr, 'تم حفظ بيانات الموظف لكن فشل تحديث الدور (يحتاج صلاحية مدير عام).'));
          }
        }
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
            await refreshFromAPI?.();
            alert(
              'هذا البريد مسجّل مسبقاً في النظام. تم تحديث قائمة الموظفين — راجع القائمة أو جرّب بريداً آخر.',
            );
          } else {
            alert('البريد الإلكتروني: ' + emailErr);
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
      if (userForm.role) {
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
      }
      setUsers((prev) => [...prev, { id: newId, ...frontPayload, password: userForm.password }]);
    }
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
  const userName = (id) => (users || []).find((u) => u.id === id)?.name || id;
  const roleName = (id) => {
    const r = (roles || []).find(
      (x) => x.id === id || String(x.id) === String(id) || x.name === id
    );
    return r ? (r.display_name_ar || r.description || r.name) : (ROLE_LABELS[id] || id);
  };

  const roleOptions = (roles || []).map((r) => r.id);

  // ── الملف الشخصي ──────────────────────────────────────────────
  const saveProfileInfo = async () => {
    if (!profileForm?.name?.trim()) { setProfileMsg('الاسم مطلوب'); return; }
    const updatedFields = { name: profileForm.name.trim(), mobile: profileForm.mobile?.trim() || '', email: profileForm.email?.trim() || '' };
    setUsers((prev) => prev.map((u) => u.id === user.id ? { ...u, ...updatedFields } : u));
    updateProfile(updatedFields);
    try { await adminApi.updateEmployee(user.id, { name: updatedFields.name, phone: updatedFields.mobile }); } catch (_) {}
    setProfileMsg('✓ تم حفظ المعلومات بنجاح');
    setTimeout(() => setProfileMsg(''), 3000);
  };

  const saveNewPassword = async () => {
    if (!pwForm.current) { setPwMsg('أدخل كلمة المرور الحالية'); return; }
    if (pwForm.next.length < 6) { setPwMsg('كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل'); return; }
    if (pwForm.next !== pwForm.confirm) { setPwMsg('كلمتا المرور الجديدة غير متطابقتين'); return; }
    try {
      await adminApi.updateEmployee(user.id, { password: pwForm.next });
      setUsers((prev) => prev.map((u) => u.id === user.id ? { ...u, password: pwForm.next } : u));
      setPwForm({ current: '', next: '', confirm: '' });
      setPwMsg('✓ تم تغيير كلمة المرور بنجاح');
    } catch (_) {
      setPwMsg('تعذّر تغيير كلمة المرور، حاول مرة أخرى');
    }
    setTimeout(() => setPwMsg(''), 3000);
  };

  return (
    <div className={styles.layout} dir="rtl">
      <aside className={styles.sidebar}>
        <h2 className={styles.sidebarTitle}>لوحة الإدارة</h2>
        <p className={styles.roleBadge}>{ROLE_LABELS[role] || role}</p>
        <nav className={styles.tabs}>
          {tabs.map((tab) => (
            <div key={tab.id}>
              <button
                type="button"
                className={`${styles.tab} ${activeTab === tab.id ? styles.tabActive : ''}`}
                onClick={() => setActiveTab(tab.id)}
              >
                {tab.label}
              </button>
              {tab.sub && activeTab === tab.id && (
                <div className={styles.subTabs}>
                  {tab.sub.map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      className={`${styles.subTab} ${projectSubTab === sub.id ? styles.subTabActive : ''}`}
                      onClick={() => setProjectSubTab(sub.id)}
                    >
                      {sub.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </nav>
        <Link to="/" className={styles.homeLink}>الرئيسية</Link>
        <button type="button" className={styles.logoutBtn} onClick={handleLogout}>
          تسجيل الخروج
        </button>
      </aside>

      <main className={styles.main}>
        {devSessionWithoutApiToken && (
          <div className={styles.devApiBanner} role="status">
            <strong>تنبيه التطوير:</strong> أنت مسجّل دخولاً محلياً بدون JWT من السيرفر. أي حفظ عبر الـ API سيعرض رسالة خطأ —
            شغّل الباكند ثم <strong>سجّل خروج</strong> و<strong>دخول</strong> من جديد بحساب حقيقي ليُخزَّن التوكن في المتصفح.
          </div>
        )}
        {/* --- المشاريع (قائمة الحجوزات) --- */}
        {activeTab === 'projects' && (hasPermission('bookings.view') || hasPermission('bookings.viewAssigned')) && (
          <section className={styles.section}>
            <h3 className={styles.sectionTitle}>
              {hasPermission('bookings.view') ? 'مشاريع' : 'باقي المشاريع'}
            </h3>
            {!bookingForm && hasPermission('bookings.add') && (
              <button type="button" className={styles.addBtn} onClick={addBooking}>+ إضافة مشروع جديد</button>
            )}
            {bookingForm ? (
              <div className={styles.formCard}>
                <h4>{bookingForm.id ? 'تعديل المشروع' : 'إضافة مشروع جديد'}</h4>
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
                          date: `${e.target.value} إلى ${f.dateTo || e.target.value}`,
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
                        onChange={(e) => setBookingForm((f) => ({
                          ...f,
                          dateTo: e.target.value,
                          date: `${f.dateFrom || e.target.value} إلى ${e.target.value}`,
                        }))}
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
                  <span>ملاحظات / رسالة</span>
                  <textarea
                    value={bookingForm.message || ''}
                    onChange={(e) => setBookingForm((f) => ({ ...f, message: e.target.value }))}
                    placeholder="ملاحظات إضافية..."
                    rows={3}
                    style={{ width: '100%', fontFamily: 'inherit', fontSize: '0.95rem', padding: '0.65rem 1rem', border: '1px solid var(--border-light)', borderRadius: 'var(--radius)', resize: 'none', boxSizing: 'border-box' }}
                  />
                </label>
                <div className={styles.formActions}>
                  <button type="button" className={styles.submitBtn} onClick={saveBooking}>حفظ</button>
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
                              const deptSelected = Array.isArray(taskForm.departmentIds) && taskForm.departmentIds.length > 0;
                              const q = (taskEmployeeSearch || '').trim().toLowerCase();
                              const visible = (users || [])
                                .filter((u) => {
                                  const hasDept = u.departmentId != null && String(u.departmentId).trim() !== '';
                                  if (!hasDept) return false;
                                  if (!deptSelected) return true;
                                  return taskForm.departmentIds.includes(String(u.departmentId || ''));
                                })
                                .filter((u) => {
                                  if (!q) return true;
                                  return (
                                    (u.name && String(u.name).toLowerCase().includes(q)) ||
                                    (u.email && String(u.email).toLowerCase().includes(q))
                                  );
                                })
                                .map((u) => String(u.id));
                              setTaskForm((f) => {
                                const prev = Array.isArray(f.assignedEmployeeIds) ? f.assignedEmployeeIds : [];
                                const next = Array.from(new Set([...prev, ...visible]));
                                return { ...f, assignedEmployeeIds: next, assignedEmployeeId: next[0] || null };
                              });
                            }}
                          >
                            تحديد الكل (النتائج)
                          </button>
                          <button
                            type="button"
                            className={styles.secondaryBtn}
                            style={{ padding: '0.2rem 0.55rem', borderRadius: '999px', fontSize: '0.8rem' }}
                            onClick={() => setTaskForm((f) => ({ ...f, assignedEmployeeIds: [], assignedEmployeeId: null }))}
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
                            .filter((u) => {
                              if (!taskEmployeeSearch?.trim()) return true;
                              const q = taskEmployeeSearch.trim().toLowerCase();
                              return (
                                (u.name && String(u.name).toLowerCase().includes(q)) ||
                                (u.email && String(u.email).toLowerCase().includes(q))
                              );
                            })
                            .filter((u) => {
                              const hasDept = u.departmentId != null && String(u.departmentId).trim() !== '';
                              if (!hasDept) return false;
                              const deptSelected = Array.isArray(taskForm.departmentIds) && taskForm.departmentIds.length > 0;
                              if (!deptSelected) return true;
                              return taskForm.departmentIds.includes(String(u.departmentId || ''));
                            })
                            .map((u) => {
                              const isSelected = Array.isArray(taskForm.assignedEmployeeIds) && taskForm.assignedEmployeeIds.includes(String(u.id));
                              const deptSelected = Array.isArray(taskForm.departmentIds) && taskForm.departmentIds.length > 0;
                              const inDept = deptSelected && taskForm.departmentIds.includes(String(u.departmentId || ''));
                              return (
                                <label
                                  key={u.id}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '0.35rem',
                                    padding: '0.35rem 0.5rem',
                                    opacity: !deptSelected || inDept ? 1 : 0.55,
                                    borderRadius: 6,
                                    border: '1px solid var(--border-light, #e2e8f0)',
                                    cursor: 'pointer',
                                    minWidth: 0,
                                  }}
                                >
                                  <input
                                    type="checkbox"
                                    checked={isSelected}
                                    onChange={(e) => {
                                      const checked = e.target.checked;
                                      setTaskForm((f) => {
                                        const prev = Array.isArray(f.assignedEmployeeIds) ? f.assignedEmployeeIds : [];
                                        const id = String(u.id);
                                        const next = checked ? Array.from(new Set([...prev, id])) : prev.filter((x) => x !== id);
                                        return { ...f, assignedEmployeeIds: next, assignedEmployeeId: next[0] || null };
                                      });
                                    }}
                                  />
                                  <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={u.name || u.email}>
                                    {u.name || u.email || `#${u.id}`}
                                  </span>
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
                <label className={styles.field}>
                  <span>الوصف</span>
                  <textarea
                    value={taskForm.description || ''}
                    onChange={(e) => setTaskForm((f) => ({ ...f, description: e.target.value }))}
                    placeholder="وصف المهمة"
                    rows={2}
                  />
                </label>
                <div className={styles.formRow}>
                  <label className={styles.field}>
                    <span>تاريخ البداية</span>
                    {taskForm.bookingId != null && !hasPermission('bookings.editTaskDate') ? (
                      <input type="text" value={taskForm.startDate || '–'} readOnly className={styles.inputReadOnly} />
                    ) : (
                      <DateTimeClickWrap className={styles.dateTimeWrap}>
                        <input
                          type="date"
                          value={toDateOnly(taskForm.startDate) || ''}
                          onChange={(e) => setTaskForm((f) => ({ ...f, startDate: e.target.value }))}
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
                          onChange={(e) => setTaskForm((f) => ({ ...f, endDate: e.target.value }))}
                        />
                      </DateTimeClickWrap>
                    )}
                  </label>
                  <label className={styles.field}>
                    <span>الوقت</span>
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
                  <button type="button" className={styles.submitBtn} onClick={saveTask}>حفظ</button>
                  <button type="button" className={styles.secondaryBtn} onClick={cancelTaskForm}>إلغاء</button>
                </div>
              </div>
            ) : (
              <>
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>الاسم</th>
                        <th>رقم الجوال / البريد</th>
                        <th>التاريخ</th>
                        <th>الوقت</th>
                        <th>الخدمة</th>
                        <th>الحالة</th>
                        {(hasPermission('bookings.edit') || hasPermission('bookings.delete')) && <th>إجراءات</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {visibleBookings.map((b) => (
                        <tr
                          key={b.id}
                          className={selectedBookingId == b.id ? styles.taskRowSelected : styles.taskRow}
                          onClick={() => setSelectedBookingId(selectedBookingId == b.id ? null : b.id)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => e.key === 'Enter' && setSelectedBookingId(selectedBookingId == b.id ? null : b.id)}
                        >
                          <td>{b.name}</td>
                          <td>{b.mobile || b.email || '–'}</td>
                          <td>{b.date}</td>
                          <td>{b.time || '–'}</td>
                          <td>{b.subject}</td>
                          <td>
                            {hasPermission('bookings.changeStatus') ? (
                              <select className={styles.select} value={b.status} onClick={(ev) => ev.stopPropagation()} onChange={(e) => updateBookingStatus(b.id, e.target.value)}>
                                {STATUS_OPTIONS_BOOKING.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                              </select>
                            ) : (
                              STATUS_OPTIONS_BOOKING.find((o) => o.value === b.status)?.label || b.status
                            )}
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
                {visibleBookings.length === 0 && <p className={styles.empty}>{seesOnlyAssignedBookings ? 'لا توجد حجوزات معينة لك.' : 'لا توجد حجوزات.'}</p>}

                {/* عند النقر على المشروع: تفاصيل المشروع ثم جدول إدارة المهام ثم جدول المنتجات وحجز الموارد */}
                {selectedBooking && (
                  <div className={styles.taskDetailPanel}>
                    <h4 className={styles.detailPanelMainTitle}>تفاصيل المشروع</h4>
                    <div className={styles.bookingInfoGrid}>
                      <div className={styles.bookingInfoItem}><span className={styles.bookingInfoLabel}>الاسم</span><span>{selectedBooking.name}</span></div>
                      <div className={styles.bookingInfoItem}><span className={styles.bookingInfoLabel}>رقم الجوال</span><span>{selectedBooking.mobile || selectedBooking.email || '–'}</span></div>
                      <div className={styles.bookingInfoItem}><span className={styles.bookingInfoLabel}>التاريخ</span><span>{selectedBooking.date}</span></div>
                      <div className={styles.bookingInfoItem}><span className={styles.bookingInfoLabel}>الوقت</span><span>{selectedBooking.time || '–'}</span></div>
                      <div className={styles.bookingInfoItem}><span className={styles.bookingInfoLabel}>الخدمة</span><span>{selectedBooking.subject}</span></div>
                      <div className={styles.bookingInfoItem}><span className={styles.bookingInfoLabel}>الحالة</span><span>{STATUS_OPTIONS_BOOKING.find((o) => o.value === selectedBooking.status)?.label || selectedBooking.status}</span></div>
                    </div>
                    {(hasPermission('bookings.edit') || hasPermission('bookings.delete')) && (
                      <div className={styles.formActions} style={{ marginTop: '0.75rem', marginBottom: '1.5rem' }}>
                        {hasPermission('bookings.edit') && <button type="button" className={styles.secondaryBtn} onClick={() => editBooking(selectedBooking)}>تعديل المشروع</button>}
                        {hasPermission('bookings.delete') && <button type="button" className={styles.dangerBtn} onClick={() => { deleteBooking(selectedBooking.id); setSelectedBookingId(null); }}>حذف المشروع</button>}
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
                                <th>الحالة</th>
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
                                <td>
                                  {hasPermission('tasks.changeStatus') ? (
                                    <select className={styles.select} value={linkedTask.status} onChange={(e) => updateTaskStatus(linkedTask.id, e.target.value)}>
                                      {Object.entries(TASK_STATUS_LABELS).map(([val, label]) => (
                                        <option key={val} value={val}>{label}</option>
                                      ))}
                                    </select>
                                  ) : (
                                    TASK_STATUS_LABELS[linkedTask.status]
                                  )}
                                </td>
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
                                const sel = (productSelections || []).find((s) => s.taskId === linkedTask.id && s.productId === prod.id);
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
                                      onChange={(e) => setProductBookingForm((f) => ({ ...f, startDate: e.target.value }))}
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
                                      onChange={(e) => setProductBookingForm((f) => ({ ...f, endDate: e.target.value }))}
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

                        {(taskDetailComments.length > 0 || canUsePrivateCommentBox || hasPermission('tasks.edit')) && (
                        <>
                        <h6 className={styles.subSectionTitle}>صندوق ملاحظات خاص</h6>
                        {canReplaceCommentAttachments && (
                          <p className={styles.sectionHint} style={{ marginTop: '-0.35rem', marginBottom: '0.75rem' }}>
                            من لديه صلاحية الاستبدال يمكنه تحميل المرفق، تعديله خارج النظام، ثم الضغط «استبدال الملف» لرفع النسخة الجديدة في نفس الموضع (للمصمم/بقية الفريق).
                          </p>
                        )}
                        <div className={styles.commentBox}>
                          <input
                            ref={replaceAttachmentFileRef}
                            type="file"
                            className={styles.hiddenFileInput}
                            aria-label="اختيار ملف لاستبدال مرفق موجود"
                            onChange={onReplaceAttachmentFileChange}
                          />
                          {taskDetailComments.length > 0 ? (
                            <div className={styles.commentFeed}>
                              {taskDetailComments.map((c) => (
                                <div key={c.id} className={styles.commentCard}>
                                  <div className={styles.commentHeader}>
                                    <span className={styles.commentAuthor}>{userName(c.userId)}</span>
                                    <span className={styles.commentTime}>{new Date(c.createdAt).toLocaleString('ar-SA')}</span>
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
                            <p className={styles.commentEmpty}>لا توجد ملاحظات بعد.</p>
                          )}
                          {canUsePrivateCommentBox && (
                            <div className={styles.commentInputWrap}>
                              <textarea
                                className={styles.commentInput}
                                value={privateComment}
                                onChange={(e) => setPrivateComment(e.target.value)}
                                placeholder="اكتب ملاحظاتك الخاصة هنا..."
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
                                  حفظ
                                </button>
                              </div>
                            </div>
                          )}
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

        {/* --- Services (unchanged) --- */}
        {activeTab === 'services' && hasPermission('services.view') && (
          <section className={styles.section}>
            <h3 className={styles.sectionTitle}>إدارة الفعاليات والخدمات</h3>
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

        {/* --- Blog --- */}
        {activeTab === 'blog' && hasPermission('blog.view') && (
          <section className={styles.section}>
            <h3 className={styles.sectionTitle}>إدارة المدونة</h3>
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
                      <span><strong>{d.name}</strong></span>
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
                        <th>القسم</th>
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
                          <td>{deptName(p.departmentId)}</td>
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
                <label className={styles.field}>
                  <span>القسم التابع له</span>
                  <select
                    className={styles.select}
                    value={productForm.departmentId || ''}
                    onChange={(e) => setProductForm((f) => ({ ...f, departmentId: e.target.value || null }))}
                  >
                    <option value="">بدون قسم</option>
                    {(departments || []).map((d) => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                </label>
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
                  <input type="email" value={userForm.email || ''} onChange={(e) => setUserForm((f) => ({ ...f, email: e.target.value }))} placeholder="example@email.com" dir="ltr" />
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
                    {(roles || []).map((r) => (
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
                  {(roles || []).map((r) => (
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

            {/* بطاقة: تغيير كلمة المرور */}
            <div className={styles.profileCard}>
              <h3 className={styles.profileCardTitle}>تغيير كلمة المرور</h3>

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
                    placeholder="6 أحرف على الأقل"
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
                <button className={styles.primaryBtn} onClick={saveNewPassword}>تغيير كلمة المرور</button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
