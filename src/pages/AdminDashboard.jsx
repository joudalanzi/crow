import React, { useState, useRef, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useAppData, mapApiComment } from '../context/AppDataContext';
import { compressAndReadAsDataUrl } from '../utils/imageStorage';
import { TASK_STATUS, TASK_STATUS_LABELS, TASK_STATUS_NEXT, ROLE_LABELS, ALL_PERMISSIONS, PERMISSION_GROUPS } from '../constants/roles';
import { adminApi, employeeApi, supervisorApi } from '../utils/api';
import styles from './AdminDashboard.module.css';

// --- المشاريع = قائمة الحجوزات (بدون قسم المهام المنفصل).
function getTabs(role, permissions = {}) {
  const has = (key) => Boolean(permissions[key]);
  const tabs = [{ id: 'profile', label: 'الملف الشخصي' }];
  if (has('bookings.view'))    tabs.push({ id: 'projects', label: 'المشاريع' });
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

/** تحويل data URL (من FileReader) إلى File لرفع multipart */
function dataUrlToFile(dataUrl, filename) {
  if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.includes(',')) {
    throw new Error('invalid data url');
  }
  const arr = dataUrl.split(',');
  const mimeMatch = arr[0].match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : 'application/octet-stream';
  const bstr = atob(arr[1]);
  let n = bstr.length;
  const u8arr = new Uint8Array(n);
  while (n--) u8arr[n] = bstr.charCodeAt(n);
  return new File([u8arr], filename || 'file', { type: mime });
}

export default function AdminDashboard() {
  const { user, logout, role, canAssignTasks, canEditProductSelection, canManageUsers, canManageDepartments, canManageProducts, isSuperAdmin, hasPermission, refreshPermissions, updateProfile } = useAuth();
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
    employeeRequests = [],
    setEmployeeRequests,
    supervisorRequests = [],
    setSupervisorRequests,
    roles = [],
    setRoles,
    refreshFromAPI,
  } = useAppData();
  const navigate = useNavigate();
  const tabs = getTabs(role, user?.permissions || {});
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
  const [commentAttachments, setCommentAttachments] = useState([]);
  const commentFileRef = useRef(null);
  const replaceAttachmentRef = useRef(null);
  const replaceAttachmentTargetRef = useRef(null);
  const [productBookingForm, setProductBookingForm] = useState(null); // { productId, quantity, startDate, startTime, endDate, endTime }
  const [taskDetailAcknowledged, setTaskDetailAcknowledged] = useState(false);
  const [requestForm, setRequestForm] = useState(null); // { type: 'missing_product'|'product_booked', productId: '' }
  const [taskEmployeeSearch, setTaskEmployeeSearch] = useState('');
  const [taskEmployeeDropdownOpen, setTaskEmployeeDropdownOpen] = useState(false);
  const serviceFileRef = useRef(null);
  const articleFileRef = useRef(null);
  const virtualEventFileRef = useRef(null);
  const productFileRef = useRef(null);

  // إذا كان التبويب الحالي غير موجود في القائمة (مثلاً إلغاء صلاحية المشاريع)، انتقل لأول تبويب
  useEffect(() => {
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

  // عند تحديث أدوار الـ API في السياق: طابق دور المستخدم الحالي بالاسم أو بالمعرّف وحدّث صلاحيات الجلسة
  useEffect(() => {
    if (!user || !roles?.length) return;
    const roleObj = roles.find(
      (r) => r.name === user.role || String(r.id) === String(user.role) || r.id === user.role
    );
    if (!roleObj?.permissions || typeof roleObj.permissions !== 'object') return;
    const normalized = Object.fromEntries(
      Object.entries(roleObj.permissions).map(([k, v]) => [k, v === true])
    );
    updateProfile({ permissions: normalized });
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
        const msg = err?.data?.message || err?.response?.data?.message;
        if (msg) alert(msg);
      });
  }, [activeTab]);

  const [virtualEventForm, setVirtualEventForm] = useState(null);

  useEffect(() => {
    setTaskDetailAcknowledged(false);
    setRequestForm(null);
  }, [selectedBookingId]);

  const bookingMap = (bookings || []).reduce((acc, b) => {
    acc[b.id] = b;
    return acc;
  }, {});

  const employees = (users || []).filter((u) => u.role === 'employee');
  const getEmployeesByDepartment = (deptId) =>
    !deptId ? [] : employees.filter((e) => e.departmentId === deptId);

  // معرف الموظف الحالي: من المستخدم أو من قائمة الموظفين (بالاسم) لضمان ظهور الحجوزات
  const currentEmployeeId =
    role === 'employee'
      ? (user?.id ??
        (users || []).find(
          (u) => u.role === 'employee' && (String(u.email || '').toLowerCase() === String(user?.email || '').toLowerCase() || String(u.username || '').toLowerCase() === String(user?.username || '').toLowerCase())
        )?.id)
      : null;

  // المشاريع: الموظف يشوف الحجوزات اللي له مهمة معينة فيها فقط
  const visibleBookings =
    role === 'employee'
      ? (bookings || []).filter((b) =>
          (tasks || []).some(
            (t) =>
              t.bookingId != null &&
              t.bookingId == b.id &&
              (String(t.assignedEmployeeId || '') === String(currentEmployeeId || '') ||
                String(t.assignedEmployeeId || '') === String(user?.id || ''))
          )
        )
      : (bookings || []);
  const selectedBooking = selectedBookingId ? (bookings || []).find((b) => b.id == selectedBookingId) : null;
  // الموظف: يشوف مهمته هو فقط — مو أي مهمة للحجز
  const linkedTask = selectedBookingId
    ? role === 'employee'
      ? (tasks || []).find(
          (t) =>
            t.bookingId == selectedBookingId &&
            (String(t.assignedEmployeeId || '') === String(currentEmployeeId || '') ||
              String(t.assignedEmployeeId || '') === String(user?.id || ''))
        )
      : (tasks || []).find((t) => t.bookingId == selectedBookingId)
    : null;
  const taskDetailComments = linkedTask ? (taskComments || []).filter((c) => c.taskId === linkedTask.id && c.isPrivate) : [];
  const taskDetailRequests = linkedTask ? (employeeRequests || []).filter((r) => r.taskId === linkedTask.id) : [];
  const taskSupervisorRequests = linkedTask ? (supervisorRequests || []).filter((r) => r.taskId === linkedTask.id) : [];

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
      const data = err?.response?.data ?? err?.data ?? {};
      alert(data?.message || (data?.errors && Object.values(data.errors).flat()[0]) || 'فشل حفظ المهمة');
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
        alert(getApiError(err, 'فشل حذف المهمة'));
        return;
      }
    }
    setTasks((prev) => prev.filter((t) => t.id !== id));
    setProductSelections((prev) => prev.filter((p) => p.taskId !== id));
    setTaskComments((prev) => prev.filter((c) => c.taskId !== id));
    setEmployeeRequests((prev) => prev.filter((r) => r.taskId !== id));
    if (taskToDelete?.bookingId === selectedBookingId) setSelectedBookingId(null);
    setTaskForm((f) => (f?.id === id ? null : f));
  };

  // Product selection: live status for a task's date range
  const getProductLiveStatus = (productId, task) => {
    if (!task?.startDate) return 'unavailable';
    const start = task.startDate;
    const end = task.endDate || task.startDate;
    const otherSelections = (productSelections || []).filter(
      (s) => s.productId === productId && s.taskId !== task.id
    );
    const conflict = otherSelections.some((s) => {
      const sStart = s.startDate || '';
      const sEnd = s.endDate || s.startDate || '';
      return sStart <= end && sEnd >= start;
    });
    const selectedForThis = (productSelections || []).some(
      (s) => s.taskId === task.id && s.productId === productId
    );
    if (selectedForThis) return 'booked_this_date'; // booked for this task
    if (conflict) return 'booked_this_date'; // booked by another task on same date
    return 'available';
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
    if (!taskDetailAcknowledged) {
      alert('يرجى الإقرار أولاً.');
      return;
    }
    const { taskId, productId, quantity, startDate, startTime, endDate, endTime } = productBookingForm;
    const taskIdNum = /^\d+$/.test(String(taskId)) ? Number(taskId) : null;
    const productIdNum = productId && /^\d+$/.test(String(productId)) ? Number(productId) : null;
    if (taskIdNum != null && productIdNum != null) {
      try {
        const payload = {
          product_id: productIdNum,
          quantity: Number(quantity) || 1,
          start_date: startDate || undefined,
          end_date: endDate || startDate || undefined,
        };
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
        const data = err?.response?.data ?? err?.data ?? {};
        alert(data?.message || (data?.errors && Object.values(data.errors).flat()[0]) || 'فشل حجز المنتج للمهمة');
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

  const onCommentFileChange = (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    files.forEach((file) => {
      const reader = new FileReader();
      reader.onload = (ev) => {
        setCommentAttachments((prev) => [
          ...prev,
          { name: file.name, type: file.type, data: ev.target.result, size: file.size },
        ]);
      };
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  const removeCommentAttachment = (idx) => {
    setCommentAttachments((prev) => prev.filter((_, i) => i !== idx));
  };

  const onReplaceAttachmentFile = async (e) => {
    const file = e.target.files?.[0];
    const target = replaceAttachmentTargetRef.current;
    replaceAttachmentTargetRef.current = null;
    e.target.value = '';
    if (!file || !target) return;
    try {
      const updated = await adminApi.replaceCommentAttachment(target.commentId, target.index, file);
      const mapped = mapApiComment(updated);
      setTaskComments((prev) => prev.map((row) => (String(row.id) === mapped.id ? mapped : row)));
    } catch (err) {
      alert(getApiError(err, 'فشل استبدال المرفق'));
    }
  };

  const savePrivateComment = async () => {
    if (!currentTaskIdForComment || (!privateComment.trim() && commentAttachments.length === 0) || !user?.id) return;
    const taskIdNum = /^\d+$/.test(String(currentTaskIdForComment)) ? Number(currentTaskIdForComment) : null;
    if (taskIdNum != null && (privateComment.trim() || commentAttachments.length > 0)) {
      try {
        let created;
        if (commentAttachments.length > 0) {
          const fd = new FormData();
          fd.append('body', privateComment.trim() || '');
          fd.append('task_id', String(taskIdNum));
          let appendedFiles = 0;
          commentAttachments.forEach((att) => {
            try {
              fd.append('attachments[]', dataUrlToFile(att.data, att.name));
              appendedFiles += 1;
            } catch (_) {
              /* تخطّ المرفق التالف */
            }
          });
          if (appendedFiles === 0) {
            alert('تعذّر تجهيز الملفات للرفع');
            return;
          }
          created = await adminApi.createCommentWithFiles(fd);
        } else {
          created = await adminApi.createComment({ body: privateComment.trim(), task_id: taskIdNum });
        }
        const mapped = mapApiComment(created);
        setTaskComments((prev) => [
          ...prev.filter((c) => !(c.taskId === currentTaskIdForComment && c.userId === user.id)),
          mapped,
        ]);
        setPrivateComment('');
        setCommentAttachments([]);
      } catch (err) {
        const data = err?.response?.data ?? err?.data ?? {};
        alert(data?.message || (data?.errors && Object.values(data.errors).flat()[0]) || 'فشل حفظ الملاحظة');
      }
      return;
    }
    setTaskComments((prev) => [
      ...prev.filter((c) => !(c.taskId === currentTaskIdForComment && c.userId === user.id)),
      {
        id: String(Date.now()),
        taskId: currentTaskIdForComment,
        userId: user.id,
        comment: privateComment.trim(),
        attachments: commentAttachments,
        isPrivate: true,
        createdAt: new Date().toISOString(),
        fromServer: false,
      },
    ]);
    setPrivateComment('');
    setCommentAttachments([]);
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

    // أضف الطلب محلياً فوراً لتجربة سريعة
    setEmployeeRequests((prev) => [
      ...prev,
      {
        id: localId,
        taskId: currentTaskIdForComment,
        type,
        productId: resolvedProductId,
        productName,
        message,
        status: 'pending',
        createdAt: new Date().toISOString(),
      },
    ]);

    // أرسل طلب الدعم إلى الـ API: أدمن يرسل نيابة عن موظف، أو موظف يرسل بنفسه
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
      if (role === 'super_admin' || role === 'admin' || role === 'supervisor') {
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
        setEmployeeRequests((prev) =>
          prev.map((r) => (r.id === localId ? { ...r, id: String(created.id), supportRequestId: created.id } : r))
        );
      }
    } catch (err) {
      const data = err?.response?.data ?? err?.data ?? {};
      alert(data?.message || (data?.errors && Object.values(data.errors).flat()[0]) || 'فشل إرسال طلب الدعم');
    }

    setRequestForm(null);
  };

  // المشرف يصعّد طلب الموظف إلى المدير
  const supervisorEscalateToAdmin = async (empRequest) => {
    if (!linkedTask) return;
    const supportId = empRequest.supportRequestId ?? empRequest.id;
    const product = (resources || []).find((p) => p.id === empRequest.productId);
    const productName = product?.name || empRequest.productName || empRequest.message;
    setEmployeeRequests((prev) =>
      prev.map((r) => (r.id === empRequest.id ? { ...r, status: 'in_progress' } : r))
    );
    setSupervisorRequests((prev) =>
      prev.some((r) => r.id === String(supportId))
        ? prev.map((r) => (r.id === String(supportId) ? { ...r, status: 'in_progress' } : r))
        : [
            ...prev,
            {
              id: String(supportId),
              employeeRequestId: empRequest.id,
              taskId: linkedTask.id,
              type: empRequest.type,
              productId: empRequest.productId || null,
              productName,
              message: empRequest.message,
              status: 'in_progress',
              supervisorId: user?.id,
              createdAt: empRequest.createdAt || new Date().toISOString(),
              resolvedAt: null,
            },
          ]
    );
    try {
      if (role === 'supervisor') {
        await supervisorApi.updateSupportRequest(Number(supportId), { status: 'in_progress' });
      } else {
        await adminApi.updateSupportRequest(Number(supportId), { status: 'in_progress' });
      }
    } catch (_) {}
  };

  // المدير: تم التوفير أو إلغاء الحجز
  const adminResolveSupRequest = async (supReqId, resolution = 'resolved') => {
    setSupervisorRequests((prev) =>
      prev.map((r) =>
        r.id === supReqId ? { ...r, status: resolution, resolvedAt: new Date().toISOString() } : r
      )
    );
    setEmployeeRequests((prev) =>
      prev.map((r) => (r.id === supReqId ? { ...r, status: resolution, resolvedAt: new Date().toISOString() } : r))
    );
    try {
      await adminApi.updateSupportRequest(Number(supReqId), { status: resolution === 'cancelled' ? 'closed' : resolution });
    } catch (_) {}
  };

  // المشرف يُشعر الموظف بالتوفير
  const supervisorNotifyEmployee = async (empRequestId, newStatus = 'resolved') => {
    setEmployeeRequests((prev) =>
      prev.map((r) => (r.id === empRequestId ? { ...r, status: newStatus } : r))
    );
    setSupervisorRequests((prev) =>
      prev.map((r) => (r.id === empRequestId ? { ...r, status: newStatus } : r))
    );
    try {
      if (role === 'supervisor') {
        await supervisorApi.updateSupportRequest(Number(empRequestId), { status: newStatus });
      } else {
        await adminApi.updateSupportRequest(Number(empRequestId), { status: newStatus });
      }
    } catch (_) {}
  };

  // المشرف يلغي الحجز الفعلي ويشعر الموظف
  const supervisorCancelBookingAndNotify = async (empRequestId) => {
    if (selectedBookingId) {
      setBookings((prev) =>
        prev.map((b) => (b.id == selectedBookingId ? { ...b, status: 'cancelled' } : b))
      );
      try {
        await adminApi.updateBooking(selectedBookingId, { status: 'cancelled' });
      } catch (_) {}
    }
    setEmployeeRequests((prev) =>
      prev.map((r) => (r.id === empRequestId ? { ...r, status: 'closed' } : r))
    );
    setSupervisorRequests((prev) =>
      prev.map((r) => (r.id === empRequestId ? { ...r, status: 'closed' } : r))
    );
    try {
      if (role === 'supervisor') {
        await supervisorApi.updateSupportRequest(Number(empRequestId), { status: 'closed' });
      } else {
        await adminApi.updateSupportRequest(Number(empRequestId), { status: 'closed' });
      }
    } catch (_) {}
  };

  // Bookings
  const updateBookingStatus = async (id, status) => {
    setBookings((prev) => prev.map((b) => (b.id === id ? { ...b, status } : b)));
    try {
      await adminApi.updateBooking(id, { status });
    } catch (err) {
      alert(getApiError(err, 'فشل تحديث حالة المشروع'));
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
        alert(getApiError(err, 'فشل تحديث المشروع'));
        return;
      }
    } else {
      // إضافة جديد
      let newId = String(Date.now());
      try {
        const created = await adminApi.createBooking(apiPayload);
        newId = String(created?.id ?? created?.data?.id ?? newId);
      } catch (err) {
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
      alert(getApiError(err, 'فشل حذف المشروع'));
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
        alert(getApiError(err, 'فشل حفظ الخدمة'));
        return;
      }
    } else {
      let newId = Date.now();
      try {
        const created = await adminApi.createService(apiPayload);
        newId = created?.id || newId;
      } catch (err) {
        alert(getApiError(err, 'فشل إضافة الخدمة'));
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
      alert(getApiError(err, 'فشل حذف الخدمة'));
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
        alert(getApiError(err, 'فشل حفظ المقال'));
        return;
      }
    } else {
      let newId = Date.now();
      try {
        const created = await adminApi.createBlog(apiPayload);
        newId = created?.id || newId;
      } catch (err) {
        alert(getApiError(err, 'فشل إضافة المقال'));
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
      alert(getApiError(err, 'فشل حذف المقال'));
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
        alert(getApiError(err, 'فشل حفظ القسم'));
        return;
      }
    } else {
      let newId = 'dept-' + Date.now();
      try {
        const created = await adminApi.createDepartment({ name: departmentForm.name });
        newId = String(created?.id || newId);
      } catch (err) {
        alert(getApiError(err, 'فشل إضافة القسم'));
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
      alert(getApiError(err, 'فشل حذف القسم'));
    }
  };

  // Products (Admin only) - use resources as products
  const addProduct = () => setProductForm({ id: null, name: '', description: '', image: '', departmentId: '', usageCap: {} });
  const editProduct = (p) => { setSelectedProductId(null); setProductForm({ ...p, description: p.description || '', image: p.image || '', departmentId: p.departmentId || '', usageCap: p.usageCap || {} }); };
  const cancelProductForm = () => { setProductForm(null); setSelectedProductId(null); };
  const saveProduct = async () => {
    if (!productForm?.name?.trim()) return;
    const frontPayload = { name: productForm.name, description: productForm.description || '', image: productForm.image || '', departmentId: productForm.departmentId || null, usageCap: productForm.usageCap || {} };
    const apiPayload = { name: productForm.name, description: productForm.description || '', image: productForm.image || '', category: 'general', quantity: 1, department_id: productForm.departmentId || null };
    if (productForm.id) {
      setResources((prev) => prev.map((x) => (x.id === productForm.id ? { ...x, ...frontPayload } : x)));
      try {
        await adminApi.updateProduct(productForm.id, apiPayload);
      } catch (err) {
        alert(getApiError(err, 'فشل حفظ المنتج'));
        return;
      }
    } else {
      let newId = 'prod-' + Date.now();
      try {
        const created = await adminApi.createProduct(apiPayload);
        newId = String(created?.id || newId);
      } catch (err) {
        alert(getApiError(err, 'فشل إضافة المنتج'));
        return;
      }
      setResources((prev) => [...prev, { id: newId, ...frontPayload }]);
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
      alert(getApiError(err, 'فشل حذف المنتج'));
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
          alert(
            getApiError(roleErr, 'تم حفظ بيانات الموظف لكن فشل تحديث الدور (يحتاج صلاحية مدير عام).'),
          );
        }
      }
    } else {
      // إنشاء مستخدم جديد — لا ندمج فشل تعيين الدور مع خطأ إنشاء الحساب (تجنّب إعادة المحاولة برسالة «بريد مكرر» بعد نجاح الإنشاء)
      let newId = String(Date.now());
      try {
        const created = await adminApi.createEmployee({ ...apiPayload, password: userForm.password.trim() });
        newId = String(created?.id || newId);
      } catch (err) {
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
          alert(
            getApiError(
              roleErr,
              'تم إنشاء الموظف لكن فشل تعيين الدور (يحتاج صلاحية مدير عام). يمكنك تعديل الدور لاحقاً.',
            ),
          );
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
      alert(getApiError(err, 'فشل حذف الموظف'));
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
        setRoles((prev) => prev.map((r) => (r.id === String(roleForm.id) ? { ...updated } : r)));
      } else {
        const created = await adminApi.createRole(payload);
        setRoles((prev) => [...prev, created]);
      }
      setRoleForm(null);
    } catch (err) {
      const data = err?.response?.data ?? err?.data ?? {};
      const msg = data?.message || (data?.errors && Object.values(data.errors).flat()[0]) || 'فشل حفظ الدور';
      alert(msg);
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
        alert(getApiError(err, 'فشل حذف الدور'));
        return;
      }
    }
    setRoles((prev) => prev.filter((r) => r.id !== id));
    if (permissionsPanel === id) setPermissionsPanel(null);
  };
  const toggleRolePermission = (roleId, permKey) => {
    setRoles((prev) =>
      prev.map((r) =>
        r.id === roleId
          ? { ...r, permissions: { ...r.permissions, [permKey]: !r.permissions[permKey] } }
          : r
      )
    );
  };
  const setAllGroupPermissions = (roleId, keys, value) => {
    setRoles((prev) =>
      prev.map((r) => {
        if (r.id !== roleId) return r;
        const updated = { ...r.permissions };
        keys.forEach((k) => { updated[k] = value; });
        return { ...r, permissions: updated };
      })
    );
  };
  const saveRolePermissions = async (roleId) => {
    const r = (roles || []).find((x) => x.id === roleId);
    if (!r || !/^\d+$/.test(String(roleId))) return;
    try {
      const updated = await adminApi.updateRole(roleId, { permissions: r.permissions || {} });
      setRoles((prev) => prev.map((x) => (x.id === String(roleId) ? { ...updated } : x)));
      setRolePermissionsMsg('تم حفظ الصلاحيات لهذا الدور.');
      setTimeout(() => setRolePermissionsMsg(''), 2500);
    } catch (err) {
      const data = err?.response?.data ?? err?.data ?? {};
      alert(data?.message || 'فشل حفظ الصلاحيات');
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
        {/* --- المشاريع (قائمة الحجوزات) --- */}
        {activeTab === 'projects' && (
          <section className={styles.section}>
            <h3 className={styles.sectionTitle}>مشاريع</h3>
            {role === 'employee' && (
              <p className={styles.sectionHint}>عرض الحجوزات التي لديك مهمة معينة فيها فقط.</p>
            )}
            {!bookingForm && (hasPermission('bookings.add') || role === 'super_admin') && (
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
                  <select className={styles.select} value={bookingForm.status} onChange={(e) => setBookingForm((f) => ({ ...f, status: e.target.value }))}>
                    {STATUS_OPTIONS_BOOKING.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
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
                    <select
                      className={styles.select}
                      value={taskForm.status}
                      onChange={(e) => setTaskForm((f) => ({ ...f, status: e.target.value }))}
                    >
                      {Object.entries(TASK_STATUS_LABELS).map(([val, label]) => (
                        <option key={val} value={val}>{label}</option>
                      ))}
                    </select>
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
                {visibleBookings.length === 0 && <p className={styles.empty}>{role === 'employee' ? 'لا توجد حجوزات معينة لك.' : 'لا توجد حجوزات.'}</p>}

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
                    <h5 className={styles.subSectionTitle}>٢. جدول المنتجات وحجز الموارد</h5>
                    {linkedTask ? (
                      <>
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
                                      if (canEditProductSelection && !isDisabled) openProductBookingForm(linkedTask.id, prod.id, linkedTask);
                                    }}
                                    onKeyDown={(e) => { if (e.key === 'Enter' && canEditProductSelection && !isDisabled) openProductBookingForm(linkedTask.id, prod.id, linkedTask); }}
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
                                    {canEditProductSelection && (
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
                              {canEditProductSelection && (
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

                        <h6 className={styles.subSectionTitle}>صندوق ملاحظات خاص</h6>
                        <div className={styles.commentBox}>
                          <input
                            ref={replaceAttachmentRef}
                            type="file"
                            className={styles.hiddenInput}
                            aria-hidden
                            onChange={onReplaceAttachmentFile}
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
                                        const canReplace = hasPermission('attachments.edit') && c.fromServer === true;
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
                                              {canReplace ? (
                                                <button
                                                  type="button"
                                                  className={styles.commentAttachActionBtn}
                                                  onClick={() => {
                                                    replaceAttachmentTargetRef.current = { commentId: c.id, index: i };
                                                    requestAnimationFrame(() => replaceAttachmentRef.current?.click());
                                                  }}
                                                >
                                                  استبدال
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
                          {canEditProductSelection && (
                            <div className={styles.commentInputWrap}>
                              <textarea
                                className={styles.commentInput}
                                value={privateComment}
                                onChange={(e) => setPrivateComment(e.target.value)}
                                placeholder="اكتب ملاحظاتك الخاصة هنا..."
                                rows={3}
                              />
                              {commentAttachments.length > 0 && (
                                <div className={styles.commentPreviewList}>
                                  {commentAttachments.map((att, i) => (
                                    <div key={i} className={styles.commentPreviewItem}>
                                      {att.type?.startsWith('image/') && (
                                        <img src={att.data} alt={att.name} className={styles.commentPreviewThumb} />
                                      )}
                                      <span className={styles.commentPreviewName}>{att.name}</span>
                                      <button type="button" className={styles.commentPreviewRemove} onClick={() => removeCommentAttachment(i)}>✕</button>
                                    </div>
                                  ))}
                                </div>
                              )}
                              <div className={styles.commentActions}>
                                <input
                                  ref={commentFileRef}
                                  type="file"
                                  multiple
                                  className={styles.hiddenInput}
                                  aria-hidden
                                  onChange={onCommentFileChange}
                                />
                                <button
                                  type="button"
                                  className={styles.commentAttachBtn}
                                  onClick={() => commentFileRef.current?.click()}
                                  title="إرفاق ملف"
                                >
                                  📎 إرفاق
                                </button>
                                <button
                                  type="button"
                                  className={styles.submitBtn}
                                  disabled={!privateComment.trim() && commentAttachments.length === 0}
                                  onClick={savePrivateComment}
                                >
                                  حفظ
                                </button>
                              </div>
                            </div>
                          )}
                        </div>

                        <h6 className={styles.subSectionTitle}>نظام طلبات الدعم</h6>

                        {/* الموظف: إنشاء طلب مع اختيار المنتج */}
                        {canEditProductSelection && (
                          !requestForm ? (
                            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
                              <button type="button" className={styles.secondaryBtn} onClick={() => setRequestForm({ type: 'missing_product', productId: '' })}>
                                المنتج غير موجود
                              </button>
                              <button type="button" className={styles.secondaryBtn} onClick={() => setRequestForm({ type: 'product_booked', productId: '' })}>
                                المنتج محجوز في هذا التاريخ
                              </button>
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

                        {/* طلبات الموظف للمشرف — يراها الموظف والمشرف والمدير */}
                        {taskDetailRequests.length > 0 && (
                          <div className={styles.requestList}>
                            <strong>{canEditProductSelection ? 'طلباتك للمشرف:' : 'طلبات الموظفين:'}</strong>
                            {taskDetailRequests.map((r) => {
                              const linkedSupReq = taskSupervisorRequests.find((sr) => sr.employeeRequestId === r.id);
                              const statusClass =
                                r.status === 'resolved' ? styles.statusResolved
                                : r.status === 'cancelled' ? styles.statusCancelled
                                : r.status === 'escalated' ? styles.statusEscalated
                                : styles.statusPending;
                              const statusLabel =
                                r.status === 'resolved' ? '✓ تم التوفير'
                                : r.status === 'cancelled' ? '✗ تم إلغاء الحجز'
                                : r.status === 'escalated' ? 'قيد المعالجة'
                                : 'بانتظار المشرف';
                              return (
                                <div key={r.id} className={styles.requestRow}>
                                  <span className={styles.requestProductName}>
                                    {r.productName || (r.type === 'missing_product' ? 'منتج غير موجود' : 'منتج محجوز')}
                                  </span>
                                  <span className={styles.requestTypeTag}>
                                    {r.type === 'missing_product' ? 'غير موجود' : 'محجوز'}
                                  </span>
                                  <span className={statusClass}>{statusLabel}</span>
                                  <span className={styles.meta}>{new Date(r.createdAt).toLocaleString('ar-SA')}</span>
                                  {/* المشرف: إرسال للمدير */}
                                  {role === 'supervisor' && r.status === 'pending' && (
                                    <button type="button" className={styles.escalateBtn} onClick={() => supervisorEscalateToAdmin(r)}>
                                      إرسال للمدير ↑
                                    </button>
                                  )}
                                  {/* المشرف: إشعار الموظف بعد رد المدير */}
                                  {role === 'supervisor' && r.status === 'escalated' && linkedSupReq?.status === 'resolved' && (
                                    <button type="button" className={styles.notifyBtn} onClick={() => supervisorNotifyEmployee(r.id, 'resolved')}>
                                      إشعار الموظف: تم التوفير ✓
                                    </button>
                                  )}
                                  {role === 'supervisor' && r.status === 'escalated' && linkedSupReq?.status === 'cancelled' && (
                                    <button type="button" className={styles.cancelBookingBtn} onClick={() => supervisorCancelBookingAndNotify(r.id)}>
                                      إلغاء الحجز وإشعار الموظف ✗
                                    </button>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {/* طلبات المشرف للمدير — يراها المشرف والمدير */}
                        {(role === 'supervisor' || canManageUsers) && taskSupervisorRequests.length > 0 && (
                          <div className={styles.requestList} style={{ marginTop: '0.75rem' }}>
                            <strong>{canManageUsers ? 'طلبات المشرفين:' : 'طلباتك للمدير:'}</strong>
                            {taskSupervisorRequests.map((sr) => (
                              <div key={sr.id} className={styles.requestRow}>
                                <span className={styles.requestProductName}>{sr.productName || sr.message}</span>
                                <span className={styles.requestTypeTag}>
                                  {sr.type === 'missing_product' ? 'غير موجود' : 'محجوز'}
                                </span>
                                <span className={
                                  sr.status === 'resolved' ? styles.statusResolved
                                  : sr.status === 'cancelled' ? styles.statusCancelled
                                  : styles.statusPending
                                }>
                                  {sr.status === 'resolved' ? '✓ تم التوفير' : sr.status === 'cancelled' ? '✗ تم إلغاء الحجز' : 'بانتظار المدير'}
                                </span>
                                <span className={styles.meta}>{new Date(sr.createdAt).toLocaleString('ar-SA')}</span>
                                {/* المدير: خيارين — توفير أو إلغاء */}
                                {canManageUsers && sr.status === 'pending' && (
                                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                                    <button type="button" className={styles.resolveBtn} onClick={() => adminResolveSupRequest(sr.id, 'resolved')}>
                                      تم التوفير ✓
                                    </button>
                                    <button type="button" className={styles.cancelBookingBtn} onClick={() => adminResolveSupRequest(sr.id, 'cancelled')}>
                                      إلغاء الحجز ✗
                                    </button>
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}

                        <div className={styles.detailBlock} style={{ marginTop: '1.5rem' }}>
                          <button type="button" className={styles.submitBtn} onClick={() => setSelectedBookingId(null)}>
                            إغلاق
                          </button>
                        </div>
                      </>
                    ) : (
                      <>
                        <p className={styles.empty}>أضف مهمة مرتبطة بالمشروع أولاً لتفعيل جدول المنتجات وحجز الموارد.</p>
                        <div className={styles.detailBlock} style={{ marginTop: '1.5rem' }}>
                          <button type="button" className={styles.submitBtn} onClick={() => setSelectedBookingId(null)}>
                            إغلاق
                          </button>
                        </div>
                      </>
                    )}
                    </div>
                  </div>
                )}
              </>
            )}
          </section>
        )}

        {/* --- Services (unchanged) --- */}
        {activeTab === 'services' && (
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
        {activeTab === 'blog' && (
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
                      {showEmployeePassword ? '🙈' : '👁'}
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
                          className={permissionsPanel === r.id ? styles.submitBtn : styles.secondaryBtn}
                          onClick={() => setPermissionsPanel((prev) => (prev === r.id ? null : r.id))}
                        >
                          {permissionsPanel === r.id ? 'إغلاق الصلاحيات' : 'إدارة الصلاحيات'}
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
              const editedRole = (roles || []).find((r) => r.id === permissionsPanel);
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
