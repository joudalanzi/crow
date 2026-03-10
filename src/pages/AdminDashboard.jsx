import React, { useState, useRef, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useAppData } from '../context/AppDataContext';
import { compressAndReadAsDataUrl } from '../utils/imageStorage';
import { TASK_STATUS, TASK_STATUS_LABELS, TASK_STATUS_NEXT, ROLE_LABELS, ALL_PERMISSIONS, PERMISSION_GROUPS } from '../constants/roles';
import styles from './AdminDashboard.module.css';

// --- المشاريع = قائمة الحجوزات (بدون قسم المهام المنفصل).
function getTabs(role, permissions = {}) {
  const has = (key) => Boolean(permissions[key]);
  const tabs = [{ id: 'profile', label: 'الملف الشخصي' }, { id: 'projects', label: 'المشاريع' }];
  if (role !== 'employee') {
    tabs.push({ id: 'services', label: 'إدارة الفعاليات والخدمات' });
    tabs.push({ id: 'blog', label: 'إدارة المدونة' });
  }
  if (has('departments.view')) tabs.push({ id: 'departments', label: 'الأقسام' });
  if (has('products.view'))    tabs.push({ id: 'products',    label: 'المنتجات' });
  if (has('users.view'))       tabs.push({ id: 'employees',   label: 'الموظفين' });
  if (has('permissions.edit')) tabs.push({ id: 'roles',       label: 'الأدوار' });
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

export default function AdminDashboard() {
  const { user, logout, role, canAssignTasks, canEditProductSelection, canManageUsers, canManageDepartments, canManageProducts, isSuperAdmin, hasPermission, refreshPermissions, updateProfile } = useAuth();
  const {
    services,
    setServices,
    articles,
    setArticles,
    bookings = [],
    setBookings,
    galleryImages = [],
    setGalleryImages,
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
  const [userForm, setUserForm] = useState(null);
  const [roleForm, setRoleForm] = useState(null);
  const [permissionsPanel, setPermissionsPanel] = useState(null);
  const [profileForm, setProfileForm] = useState(null);
  const [profileMsg, setProfileMsg] = useState('');
  const [pwForm, setPwForm] = useState({ current: '', next: '', confirm: '' });
  const [pwMsg, setPwMsg] = useState('');
  const [privateComment, setPrivateComment] = useState('');
  const [taskDetailAcknowledged, setTaskDetailAcknowledged] = useState(false);
  const [requestForm, setRequestForm] = useState(null); // { type: 'missing_product'|'product_booked', productId: '' }
  const serviceFileRef = useRef(null);
  const articleFileRef = useRef(null);
  const galleryFileRef = useRef(null);
  const virtualEventFileRef = useRef(null);
  const productFileRef = useRef(null);

  // تهيئة نموذج الملف الشخصي من بيانات الجلسة الحالية
  useEffect(() => {
    if (activeTab === 'profile' && user) {
      setProfileForm({ name: user.name || '', mobile: user.mobile || '', email: user.email || '' });
      setProfileMsg('');
      setPwForm({ current: '', next: '', confirm: '' });
      setPwMsg('');
    }
  }, [activeTab, user]);

  const [galleryEditIndex, setGalleryEditIndex] = useState(null);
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
      assignedEmployeeId: '',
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
    setTaskForm({ ...t, ...fromBooking, updatedAt: new Date().toISOString() });
  };
  const cancelTaskForm = () => setTaskForm(null);
  const saveTask = () => {
    if (!taskForm?.name?.trim()) return;
    const payload = {
      name: taskForm.name,
      description: taskForm.description || '',
      departmentId: taskForm.departmentId || null,
      assignedEmployeeId: taskForm.assignedEmployeeId || null,
      startDate: taskForm.startDate || '',
      endDate: taskForm.endDate || '',
      time: taskForm.time || '',
      status: taskForm.status,
      bookingId: taskForm.bookingId || null,
      updatedAt: new Date().toISOString(),
    };
    if (taskForm.id) {
      setTasks((prev) => prev.map((x) => (x.id === taskForm.id ? { ...x, ...payload } : x)));
    } else {
      setTasks((prev) => [...prev, { id: String(Date.now()), createdAt: new Date().toISOString(), ...payload }]);
    }
    setTaskForm(null);
  };
  const updateTaskStatus = (taskId, status) => {
    setTasks((prev) =>
      prev.map((t) =>
        t.id === taskId ? { ...t, status, updatedAt: new Date().toISOString() } : t
      )
    );
  };
  const deleteTask = (id) => {
    const taskToDelete = (tasks || []).find((t) => t.id === id);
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

  const toggleProductSelection = (taskId, productId, task) => {
    const status = getProductLiveStatus(productId, task);
    if (status === 'booked_this_date') return; // can't double-book
    const existing = (productSelections || []).find(
      (s) => s.taskId === taskId && s.productId === productId
    );
    if (existing) {
      setProductSelections((prev) => prev.filter((s) => !(s.taskId === taskId && s.productId === productId)));
    } else {
      setProductSelections((prev) => [
        ...prev,
        {
          id: String(Date.now()),
          taskId,
          productId,
          startDate: task.startDate,
          endDate: task.endDate || task.startDate,
        },
      ]);
    }
  };

  const currentTaskIdForComment = linkedTask?.id;
  const savePrivateComment = () => {
    if (!currentTaskIdForComment || !privateComment.trim() || !user?.id) return;
    setTaskComments((prev) => [
      ...prev.filter((c) => !(c.taskId === currentTaskIdForComment && c.userId === user.id)),
      {
        id: String(Date.now()),
        taskId: currentTaskIdForComment,
        userId: user.id,
        comment: privateComment.trim(),
        isPrivate: true,
        createdAt: new Date().toISOString(),
      },
    ]);
    setPrivateComment('');
  };

  const createRequestForSupervisor = (type, productId, productText) => {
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
    setEmployeeRequests((prev) => [
      ...prev,
      {
        id: String(Date.now()),
        taskId: currentTaskIdForComment,
        type,
        productId: resolvedProductId,
        productName,
        message: type === 'missing_product'
          ? `المنتج غير موجود في القائمة: ${productName}`
          : `المنتج محجوز في التاريخ المطلوب: ${productName}`,
        status: 'pending',
        createdAt: new Date().toISOString(),
      },
    ]);
    setRequestForm(null);
  };

  // المشرف يصعّد طلب الموظف إلى المدير
  const supervisorEscalateToAdmin = (empRequest) => {
    if (!linkedTask) return;
    const product = (resources || []).find((p) => p.id === empRequest.productId);
    const productName = product?.name || empRequest.productName || empRequest.message;
    setEmployeeRequests((prev) =>
      prev.map((r) => (r.id === empRequest.id ? { ...r, status: 'escalated' } : r))
    );
    setSupervisorRequests((prev) => [
      ...prev,
      {
        id: String(Date.now()),
        employeeRequestId: empRequest.id,
        taskId: linkedTask.id,
        type: empRequest.type,
        productId: empRequest.productId || null,
        productName,
        message: empRequest.message,
        status: 'pending',
        supervisorId: user?.id,
        createdAt: new Date().toISOString(),
        resolvedAt: null,
      },
    ]);
  };

  // المدير: تم التوفير أو إلغاء الحجز
  const adminResolveSupRequest = (supReqId, resolution = 'resolved') => {
    setSupervisorRequests((prev) =>
      prev.map((r) =>
        r.id === supReqId ? { ...r, status: resolution, resolvedAt: new Date().toISOString() } : r
      )
    );
  };

  // المشرف يُشعر الموظف بالتوفير
  const supervisorNotifyEmployee = (empRequestId, newStatus = 'resolved') => {
    setEmployeeRequests((prev) =>
      prev.map((r) => (r.id === empRequestId ? { ...r, status: newStatus } : r))
    );
  };

  // المشرف يلغي الحجز الفعلي ويشعر الموظف
  const supervisorCancelBookingAndNotify = (empRequestId) => {
    if (selectedBookingId) {
      setBookings((prev) =>
        prev.map((b) => (b.id == selectedBookingId ? { ...b, status: 'cancelled' } : b))
      );
    }
    setEmployeeRequests((prev) =>
      prev.map((r) => (r.id === empRequestId ? { ...r, status: 'cancelled' } : r))
    );
  };

  // Bookings (no resource management panel)
  const updateBookingStatus = (id, status) => {
    setBookings((prev) => prev.map((b) => (b.id === id ? { ...b, status } : b)));
  };
  const editBooking = (b) => {
    setBookingForm({ ...b, type: b.type || inferBookingType(b.subject) });
    setActiveTab('projects');
    setSelectedBookingId(null);
  };
  const cancelBookingForm = () => setBookingForm(null);
  const saveBooking = () => {
    const hasContact = (bookingForm?.mobile?.trim() || bookingForm?.email?.trim());
    if (!bookingForm?.name?.trim() || !hasContact) return;
    setBookings((prev) => prev.map((x) => (x.id === bookingForm.id ? { ...bookingForm } : x)));
    setBookingForm(null);
  };
  const deleteBooking = (id) => {
    setBookings((prev) => prev.filter((b) => b.id !== id));
    setBookingForm((f) => (f?.id === id ? null : f));
  };

  // Services, Articles, Gallery, VirtualEvents (unchanged logic, keep compact)
  const triggerServiceFile = () => serviceFileRef.current?.click();
  const triggerArticleFile = () => articleFileRef.current?.click();
  const addService = () => setServiceForm({ id: null, title: '', desc: '', customImage: '', hasGallery: false, youtube: false });
  const editService = (s) => setServiceForm({ ...s, customImage: s.customImage || '' });
  const cancelServiceForm = () => setServiceForm(null);
  const saveService = () => {
    if (!serviceForm?.title?.trim()) return;
    const payload = { title: serviceForm.title, desc: serviceForm.desc, customImage: serviceForm.customImage || '', hasGallery: serviceForm.hasGallery ?? false, youtube: serviceForm.youtube ?? false };
    if (serviceForm.id) {
      setServices((prev) => prev.map((x) => (x.id === serviceForm.id ? { ...x, ...payload } : x)));
    } else {
      setServices((prev) => [...prev, { id: Date.now(), ...payload }]);
    }
    setServiceForm(null);
  };
  const deleteService = (id) => setServices((prev) => prev.filter((x) => x.id !== id));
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

  const galleryList = Array.isArray(galleryImages) ? galleryImages : [];
  const onGalleryImageChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const idx = galleryEditIndex;
    setGalleryEditIndex(null);
    e.target.value = '';
    try {
      const dataUrl = await compressAndReadAsDataUrl(file);
      if (typeof idx === 'number' && idx >= 0 && idx < galleryList.length) {
        setGalleryImages((prev) => prev.map((item, i) => (i === idx ? { ...item, url: dataUrl } : item)));
      } else {
        setGalleryImages((prev) => [...prev, { id: Date.now(), url: dataUrl }]);
      }
    } catch (_) {}
    e.target.value = '';
  };
  const removeGalleryImage = (index) => setGalleryImages((prev) => prev.filter((_, i) => i !== index));
  const triggerGalleryFile = (index) => {
    setGalleryEditIndex(index);
    galleryFileRef.current?.click();
  };
  const triggerGalleryAdd = () => {
    setGalleryEditIndex(null);
    galleryFileRef.current?.click();
  };

  const addVirtualEvent = () => setVirtualEventForm({ id: null, title: '', image: '' });
  const editVirtualEvent = (item) => setVirtualEventForm({ ...item, image: item.image || '' });
  const cancelVirtualEventForm = () => setVirtualEventForm(null);
  const saveVirtualEvent = () => {
    if (!virtualEventForm?.title?.trim()) return;
    const payload = { title: virtualEventForm.title, image: virtualEventForm.image || '' };
    if (virtualEventForm.id) {
      setVirtualEventsItems((prev) => prev.map((x) => (x.id === virtualEventForm.id ? { ...x, ...payload } : x)));
    } else {
      setVirtualEventsItems((prev) => [...prev, { id: Date.now(), ...payload }]);
    }
    setVirtualEventForm(null);
  };
  const deleteVirtualEvent = (id) => setVirtualEventsItems((prev) => prev.filter((x) => x.id !== id));
  const onVirtualEventImageChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressAndReadAsDataUrl(file);
      setVirtualEventForm((f) => (f ? { ...f, image: dataUrl } : f));
    } catch (_) {}
    e.target.value = '';
  };
  const removeVirtualEventImage = () => setVirtualEventForm((f) => (f ? { ...f, image: '' } : f));

  const addArticle = () => setArticleForm({ id: null, title: '', category: '', date: '', snippet: '', image: '', content: '' });
  const editArticle = (a) => setArticleForm({ ...a, image: a.image || '', content: a.content || '' });
  const cancelArticleForm = () => setArticleForm(null);
  const saveArticle = () => {
    if (!articleForm?.title?.trim()) return;
    const payload = { title: articleForm.title, category: articleForm.category, date: articleForm.date, snippet: articleForm.snippet, image: articleForm.image, content: articleForm.content || '' };
    if (articleForm.id) {
      setArticles((prev) => prev.map((x) => (x.id === articleForm.id ? { ...x, ...payload } : x)));
    } else {
      setArticles((prev) => [...prev, { id: Date.now(), ...payload }]);
    }
    setArticleForm(null);
  };
  const deleteArticle = (id) => setArticles((prev) => prev.filter((x) => x.id !== id));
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
  const saveDepartment = () => {
    if (!departmentForm?.name?.trim()) return;
    if (departmentForm.id) {
      setDepartments((prev) => prev.map((x) => (x.id === departmentForm.id ? { ...x, name: departmentForm.name } : x)));
    } else {
      setDepartments((prev) => [...prev, { id: 'dept-' + Date.now(), name: departmentForm.name }]);
    }
    setDepartmentForm(null);
  };
  const deleteDepartment = (id) => setDepartments((prev) => prev.filter((d) => d.id !== id));

  // Products (Admin only) - use resources as products
  const addProduct = () => setProductForm({ id: null, name: '', description: '', image: '', departmentId: '', usageCap: {} });
  const editProduct = (p) => setProductForm({ ...p, description: p.description || '', image: p.image || '', departmentId: p.departmentId || '', usageCap: p.usageCap || {} });
  const cancelProductForm = () => setProductForm(null);
  const saveProduct = () => {
    if (!productForm?.name?.trim()) return;
    const payload = {
      name: productForm.name,
      description: productForm.description || '',
      image: productForm.image || '',
      departmentId: productForm.departmentId || null,
      usageCap: productForm.usageCap || {},
    };
    if (productForm.id) {
      setResources((prev) => prev.map((x) => (x.id === productForm.id ? { ...x, ...payload } : x)));
    } else {
      setResources((prev) => [...prev, { id: 'prod-' + Date.now(), ...payload }]);
    }
    setProductForm(null);
  };
  const deleteProduct = (id) => setResources((prev) => prev.filter((x) => x.id !== id));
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
  const addUser = () => setUserForm({ id: null, email: '', password: '', role: 'employee', name: '', departmentId: '', mobile: '' });
  const editUser = (u) => setUserForm({ ...u, password: '' });
  const cancelUserForm = () => setUserForm(null);
  const saveUser = () => {
    if (!userForm?.email?.trim() || !userForm?.name?.trim()) return;
    const payload = {
      email: userForm.email.trim(),
      password: userForm.password || (users.find((x) => x.id === userForm.id)?.password) || 'pass',
      role: userForm.role || 'employee',
      name: userForm.name.trim(),
      mobile: userForm.mobile?.trim() || '',
      departmentId: userForm.role === 'employee' ? (userForm.departmentId || null) : null,
    };
    if (userForm.id) {
      setUsers((prev) => prev.map((x) => (x.id === userForm.id ? { ...x, ...payload } : x)));
    } else {
      setUsers((prev) => [...prev, { id: String(Date.now()), ...payload }]);
    }
    setUserForm(null);
  };
  const deleteUser = (id) => setUsers((prev) => prev.filter((u) => u.id !== id));

  // الأدوار: إدارة الأدوار وصلاحياتها (المدير العام فقط)
  // roleForm = { id, name, permissions, description } — يعرض الصلاحيات مباشرة عند الإضافة
  const addRole = () => setRoleForm({ id: null, name: '', description: '', permissions: {} });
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
  const saveRole = () => {
    if (!roleForm?.name?.trim()) return;
    if (roleForm.id) {
      setRoles((prev) => prev.map((r) => (r.id === roleForm.id ? { ...r, name: roleForm.name, description: roleForm.description || '', permissions: roleForm.permissions } : r)));
    } else {
      const newId = 'role-' + Date.now();
      setRoles((prev) => [...prev, { id: newId, name: roleForm.name, description: roleForm.description || '', permissions: roleForm.permissions || {} }]);
    }
    setRoleForm(null);
  };
  const deleteRole = (id) => {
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

  const deptName = (id) => (departments || []).find((d) => d.id === id)?.name || id;
  const userName = (id) => (users || []).find((u) => u.id === id)?.name || id;
  const roleName = (id) => (roles || []).find((r) => r.id === id)?.name || ROLE_LABELS[id] || id;

  const roleOptions = (roles || []).map((r) => r.id);

  // ── الملف الشخصي ──────────────────────────────────────────────
  const saveProfileInfo = () => {
    if (!profileForm?.name?.trim()) { setProfileMsg('الاسم مطلوب'); return; }
    const updatedFields = { name: profileForm.name.trim(), mobile: profileForm.mobile.trim(), email: profileForm.email.trim() };
    // تحديث في قائمة المستخدمين
    setUsers((prev) => prev.map((u) => u.id === user.id ? { ...u, ...updatedFields } : u));
    // تحديث الجلسة الحالية
    updateProfile(updatedFields);
    setProfileMsg('✓ تم حفظ المعلومات بنجاح');
    setTimeout(() => setProfileMsg(''), 3000);
  };

  const saveNewPassword = () => {
    const currentUser = (users || []).find((u) => u.id === user.id);
    if (!pwForm.current) { setPwMsg('أدخل كلمة المرور الحالية'); return; }
    if (currentUser?.password !== pwForm.current) { setPwMsg('كلمة المرور الحالية غير صحيحة'); return; }
    if (pwForm.next.length < 6) { setPwMsg('كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل'); return; }
    if (pwForm.next !== pwForm.confirm) { setPwMsg('كلمتا المرور الجديدة غير متطابقتين'); return; }
    setUsers((prev) => prev.map((u) => u.id === user.id ? { ...u, password: pwForm.next } : u));
    setPwForm({ current: '', next: '', confirm: '' });
    setPwMsg('✓ تم تغيير كلمة المرور بنجاح');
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
            {bookingForm ? (
              <div className={styles.formCard}>
                <h4>تفاصيل الحجز</h4>
                <label className={styles.field}>
                  <span>الاسم</span>
                  <input type="text" value={bookingForm.name} onChange={(e) => setBookingForm((f) => ({ ...f, name: e.target.value }))} placeholder="الاسم" />
                </label>
                <label className={styles.field}>
                  <span>رقم الجوال / البريد</span>
                  <input type="text" value={bookingForm.mobile || bookingForm.email} onChange={(e) => setBookingForm((f) => ({ ...f, mobile: e.target.value, email: e.target.value }))} placeholder="رقم الجوال أو البريد الإلكتروني" />
                </label>
                <label className={styles.field}>
                  <span>التاريخ</span>
                  <input type="text" value={bookingForm.date} readOnly className={styles.inputReadOnly} />
                </label>
                <label className={styles.field}>
                  <span>الوقت</span>
                  <input type="text" value={bookingForm.time || '–'} readOnly className={styles.inputReadOnly} />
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
                    <span>القسم</span>
                    <select
                      className={styles.select}
                      value={taskForm.departmentId || ''}
                      onChange={(e) =>
                        setTaskForm((f) => ({
                          ...f,
                          departmentId: e.target.value || null,
                          assignedEmployeeId: null,
                        }))
                      }
                    >
                      <option value="">اختر القسم</option>
                      {(departments || []).map((d) => (
                        <option key={d.id} value={d.id}>{d.name}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <label className={styles.field}>
                  <span>الموظف المعين</span>
                  <select
                    className={styles.select}
                    value={taskForm.assignedEmployeeId || ''}
                    onChange={(e) => setTaskForm((f) => ({ ...f, assignedEmployeeId: e.target.value || null }))}
                  >
                    <option value="">اختر الموظف</option>
                    {getEmployeesByDepartment(taskForm.departmentId).map((u) => (
                      <option key={u.id} value={u.id}>{u.name}</option>
                    ))}
                  </select>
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
                    {taskForm.bookingId != null && !canManageUsers ? (
                      <input type="text" value={taskForm.startDate || '–'} readOnly className={styles.inputReadOnly} />
                    ) : (
                      <input
                        type="date"
                        value={taskForm.startDate || ''}
                        onChange={(e) => setTaskForm((f) => ({ ...f, startDate: e.target.value }))}
                      />
                    )}
                  </label>
                  <label className={styles.field}>
                    <span>تاريخ النهاية</span>
                    {taskForm.bookingId != null && !canManageUsers ? (
                      <input type="text" value={taskForm.endDate || '–'} readOnly className={styles.inputReadOnly} />
                    ) : (
                      <input
                        type="date"
                        value={taskForm.endDate || ''}
                        onChange={(e) => setTaskForm((f) => ({ ...f, endDate: e.target.value }))}
                      />
                    )}
                  </label>
                  <label className={styles.field}>
                    <span>الوقت</span>
                    {taskForm.bookingId != null && !canManageUsers ? (
                      <input type="text" value={taskForm.time || '–'} readOnly className={styles.inputReadOnly} />
                    ) : (
                      <input
                        type="time"
                        value={taskForm.time || ''}
                        onChange={(e) => setTaskForm((f) => ({ ...f, time: e.target.value }))}
                      />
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
                        {canManageUsers && <th>إجراءات</th>}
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
                            {canManageUsers ? (
                              <select className={styles.select} value={b.status} onClick={(ev) => ev.stopPropagation()} onChange={(e) => updateBookingStatus(b.id, e.target.value)}>
                                {STATUS_OPTIONS_BOOKING.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                              </select>
                            ) : (
                              STATUS_OPTIONS_BOOKING.find((o) => o.value === b.status)?.label || b.status
                            )}
                          </td>
                          {canManageUsers && (
                            <td onClick={(e) => e.stopPropagation()}>
                              <button type="button" className={styles.secondaryBtn} onClick={() => editBooking(b)}>تعديل</button>
                              <button type="button" className={styles.dangerBtn} onClick={() => deleteBooking(b.id)}>حذف</button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {visibleBookings.length === 0 && <p className={styles.empty}>{role === 'employee' ? 'لا توجد حجوزات معينة لك.' : 'لا توجد حجوزات.'}</p>}

                {/* عند النقر على الحجز: تفاصيل الحجز ثم جدول إدارة المهام ثم جدول المنتجات وحجز الموارد */}
                {selectedBooking && (
                  <div className={styles.taskDetailPanel}>
                    <h4 className={styles.detailPanelMainTitle}>تفاصيل الحجز</h4>
                    <div className={styles.bookingInfoGrid}>
                      <div className={styles.bookingInfoItem}><span className={styles.bookingInfoLabel}>الاسم</span><span>{selectedBooking.name}</span></div>
                      <div className={styles.bookingInfoItem}><span className={styles.bookingInfoLabel}>رقم الجوال</span><span>{selectedBooking.mobile || selectedBooking.email || '–'}</span></div>
                      <div className={styles.bookingInfoItem}><span className={styles.bookingInfoLabel}>التاريخ</span><span>{selectedBooking.date}</span></div>
                      <div className={styles.bookingInfoItem}><span className={styles.bookingInfoLabel}>الوقت</span><span>{selectedBooking.time || '–'}</span></div>
                      <div className={styles.bookingInfoItem}><span className={styles.bookingInfoLabel}>الخدمة</span><span>{selectedBooking.subject}</span></div>
                      <div className={styles.bookingInfoItem}><span className={styles.bookingInfoLabel}>الحالة</span><span>{STATUS_OPTIONS_BOOKING.find((o) => o.value === selectedBooking.status)?.label || selectedBooking.status}</span></div>
                    </div>
                    {canManageUsers && (
                      <div className={styles.formActions} style={{ marginTop: '0.75rem', marginBottom: '1.5rem' }}>
                        <button type="button" className={styles.secondaryBtn} onClick={() => editBooking(selectedBooking)}>تعديل الحجز</button>
                        <button type="button" className={styles.dangerBtn} onClick={() => { deleteBooking(selectedBooking.id); setSelectedBookingId(null); }}>حذف الحجز</button>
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
                                {canAssignTasks && <th>إجراءات</th>}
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
                                  {canAssignTasks && TASK_STATUS_NEXT[linkedTask.status]?.length > 0 ? (
                                    <select className={styles.select} value={linkedTask.status} onChange={(e) => updateTaskStatus(linkedTask.id, e.target.value)}>
                                      <option value={linkedTask.status}>{TASK_STATUS_LABELS[linkedTask.status]}</option>
                                      {TASK_STATUS_NEXT[linkedTask.status].map((s) => <option key={s} value={s}>{TASK_STATUS_LABELS[s]}</option>)}
                                    </select>
                                  ) : (
                                    TASK_STATUS_LABELS[linkedTask.status]
                                  )}
                                </td>
                                {canAssignTasks && (
                                  <td>
                                    <button type="button" className={styles.secondaryBtn} onClick={() => editTask(linkedTask)}>تعديل</button>
                                    <button type="button" className={styles.dangerBtn} onClick={() => deleteTask(linkedTask.id)}>حذف</button>
                                  </td>
                                )}
                              </tr>
                            </tbody>
                          </table>
                        </div>
                      </>
                    ) : canAssignTasks ? (
                      <button type="button" className={styles.addBtn} onClick={() => addTask(selectedBookingId)}>إضافة مهمة لهذا الحجز</button>
                    ) : (
                      <p className={styles.empty}>لا توجد مهمة مرتبطة بهذا الحجز بعد.</p>
                    )}
                    </div>

                    <div className={styles.detailBlock}>
                    <h5 className={styles.subSectionTitle}>٢. جدول المنتجات وحجز الموارد</h5>
                    {linkedTask ? (
                      <>
                        {!linkedTask.startDate && <p className={styles.empty}>حدد تاريخ البدء للمهمة أولاً لعرض حالة المنتجات.</p>}
                        {linkedTask.startDate && (
                          <div className={styles.productSliderWrap}>
                            <div className={styles.productSlider} role="list">
                              {(resources || []).map((prod) => {
                                const liveStatus = getProductLiveStatus(prod.id, linkedTask);
                                const isSelected = (productSelections || []).some((s) => s.taskId === linkedTask.id && s.productId === prod.id);
                                const statusLabel = liveStatus === 'available' ? 'متوفر' : liveStatus === 'booked_this_date' ? 'تم حجزه في هذا التاريخ' : 'غير متاح';
                                const isDisabled = liveStatus !== 'available' && !isSelected;
                                return (
                                  <div key={prod.id} className={`${styles.productCard} ${isDisabled ? styles.productCardDisabled : ''}`} role="listitem">
                                    <div className={styles.productCardName}>{prod.name}</div>
                                    <div className={styles.productCardStatus}>{statusLabel}</div>
                                    {canEditProductSelection && (
                                      <label className={styles.productCardCheck}>
                                        <input
                                          type="checkbox"
                                          checked={isSelected}
                                          disabled={liveStatus === 'booked_this_date' && !isSelected}
                                          onChange={() => toggleProductSelection(linkedTask.id, prod.id, linkedTask)}
                                          aria-label={`حجز ${prod.name}`}
                                        />
                                        <span>حجز</span>
                                      </label>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        <h6 className={styles.subSectionTitle}>صندوق ملاحظات خاص</h6>
                        <div className={styles.commentBox}>
                          {taskDetailComments.length > 0 ? (
                            <div className={styles.commentFeed}>
                              {taskDetailComments.map((c) => (
                                <div key={c.id} className={styles.commentCard}>
                                  <div className={styles.commentHeader}>
                                    <span className={styles.commentAuthor}>{userName(c.userId)}</span>
                                    <span className={styles.commentTime}>{new Date(c.createdAt).toLocaleString('ar-SA')}</span>
                                  </div>
                                  <p className={styles.commentText}>{c.comment}</p>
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
                              <button
                                type="button"
                                className={styles.submitBtn}
                                disabled={!privateComment.trim()}
                                onClick={savePrivateComment}
                              >
                                حفظ
                              </button>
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

                        {/* الإقرار: للموظف فقط */}
                        {canEditProductSelection && (
                          <div className={styles.detailBlock} style={{ marginTop: '1.5rem' }}>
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
                            <button
                              type="button"
                              className={styles.submitBtn}
                              disabled={!taskDetailAcknowledged}
                              onClick={() => setSelectedBookingId(null)}
                            >
                              تم
                            </button>
                          </div>
                        )}
                        {/* غير الموظف: زر إغلاق بسيط */}
                        {!canEditProductSelection && (
                          <div className={styles.detailBlock} style={{ marginTop: '1.5rem' }}>
                            <button type="button" className={styles.submitBtn} onClick={() => setSelectedBookingId(null)}>
                              إغلاق
                            </button>
                          </div>
                        )}
                      </>
                    ) : (
                      <>
                        <p className={styles.empty}>أضف مهمة مرتبطة بالحجز أولاً لتفعيل جدول المنتجات وحجز الموارد.</p>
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
                <button type="button" className={styles.addBtn} onClick={addService}>إضافة فعالية</button>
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
                      <div className={styles.actions}>
                        <button type="button" className={styles.secondaryBtn} onClick={() => editService(s)}>تعديل</button>
                        <button type="button" className={styles.dangerBtn} onClick={() => deleteService(s.id)}>حذف</button>
                      </div>
                    </li>
                  ))}
                </ul>
                <h4 className={styles.subSectionTitle}>معرض الأعمال</h4>
                <input ref={galleryFileRef} type="file" accept="image/*" onChange={onGalleryImageChange} className={styles.hiddenInput} aria-hidden />
                <div className={styles.galleryAdminGrid}>
                  {galleryList.map((item, idx) => (
                    <div key={item.id || idx} className={styles.galleryAdminItem}>
                      {(item.url || item) && <img src={typeof item === 'string' ? item : item.url} alt="" className={styles.galleryAdminThumb} />}
                      <div className={styles.galleryAdminActions}>
                        <button type="button" className={styles.secondaryBtn} onClick={() => triggerGalleryFile(idx)}>تغيير</button>
                        <button type="button" className={styles.dangerBtn} onClick={() => removeGalleryImage(idx)}>حذف</button>
                      </div>
                    </div>
                  ))}
                </div>
                <button type="button" className={styles.secondaryBtn} onClick={triggerGalleryAdd}>إضافة صورة</button>
                <h4 className={styles.subSectionTitle}>عرض الفعاليات</h4>
                {!virtualEventForm ? (
                  <>
                    <button type="button" className={styles.addBtn} onClick={addVirtualEvent}>إضافة فعالية</button>
                    <ul className={styles.list}>
                      {(virtualEventsItems || []).map((item) => (
                        <li key={item.id} className={styles.listItem}>
                          <div className={styles.listItemContent}>
                            {item.image && <img src={item.image} alt="" className={styles.listThumb} />}
                            <div><strong>{item.title}</strong></div>
                          </div>
                          <div className={styles.actions}>
                            <button type="button" className={styles.secondaryBtn} onClick={() => editVirtualEvent(item)}>تعديل</button>
                            <button type="button" className={styles.dangerBtn} onClick={() => deleteVirtualEvent(item.id)}>حذف</button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <div className={styles.formCard}>
                    <h4>{virtualEventForm.id ? 'تعديل فعالية' : 'إضافة فعالية'}</h4>
                    <label className={styles.field}>
                      <span>العنوان</span>
                      <input type="text" value={virtualEventForm.title} onChange={(e) => setVirtualEventForm((f) => ({ ...f, title: e.target.value }))} placeholder="عنوان الفعالية" />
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
                      <button type="button" className={styles.submitBtn} onClick={saveVirtualEvent}>حفظ</button>
                      <button type="button" className={styles.secondaryBtn} onClick={cancelVirtualEventForm}>إلغاء</button>
                    </div>
                  </div>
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
                <button type="button" className={styles.addBtn} onClick={addArticle}>إضافة مقال</button>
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
                      <div className={styles.actions}>
                        <button type="button" className={styles.secondaryBtn} onClick={() => editArticle(a)}>تعديل</button>
                        <button type="button" className={styles.dangerBtn} onClick={() => deleteArticle(a.id)}>حذف</button>
                      </div>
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
                <button type="button" className={styles.addBtn} onClick={addDepartment}>إضافة قسم</button>
                <ul className={styles.list}>
                  {(departments || []).map((d) => (
                    <li key={d.id} className={styles.listItem}>
                      <span><strong>{d.name}</strong></span>
                      <div className={styles.actions}>
                        <button type="button" className={styles.secondaryBtn} onClick={() => editDepartment(d)}>تعديل</button>
                        <button type="button" className={styles.dangerBtn} onClick={() => deleteDepartment(d.id)}>حذف</button>
                      </div>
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
                <button type="button" className={styles.addBtn} onClick={addProduct}>إضافة منتج</button>
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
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
                        <tr key={p.id}>
                          <td>
                            {p.image
                              ? <img src={p.image} alt={p.name} style={{ width: 48, height: 48, objectFit: 'cover', borderRadius: 6 }} />
                              : <span className={styles.meta}>—</span>}
                          </td>
                          <td><strong>{p.name}</strong></td>
                          <td>{deptName(p.departmentId)}</td>
                          <td><span className={styles.meta}>{(p.description || '').slice(0, 40)}{(p.description || '').length > 40 ? '…' : ''}</span></td>
                          <td>
                            <div className={styles.actions}>
                              <button type="button" className={styles.secondaryBtn} onClick={() => editProduct(p)}>تعديل</button>
                              <button type="button" className={styles.dangerBtn} onClick={() => deleteProduct(p.id)}>حذف</button>
                            </div>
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
                <button type="button" className={styles.addBtn} onClick={addUser}>إضافة موظف</button>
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
                            <div className={styles.actions}>
                              <button type="button" className={styles.secondaryBtn} onClick={() => editUser(u)}>تعديل</button>
                              <button type="button" className={styles.dangerBtn} onClick={() => deleteUser(u.id)}>حذف</button>
                            </div>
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
                  <input type="password" value={userForm.password || ''} onChange={(e) => setUserForm((f) => ({ ...f, password: e.target.value }))} placeholder="كلمة السر" />
                </label>
                <label className={styles.field}>
                  <span>الاسم المعروض</span>
                  <input type="text" value={userForm.name} onChange={(e) => setUserForm((f) => ({ ...f, name: e.target.value }))} placeholder="الاسم" />
                </label>
                <label className={styles.field}>
                  <span>الدور</span>
                  <select
                    className={styles.select}
                    value={userForm.role || 'employee'}
                    onChange={(e) => setUserForm((f) => ({ ...f, role: e.target.value }))}
                  >
                    {(roles || []).map((r) => (
                      <option key={r.id} value={r.id}>{r.name}</option>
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
                        <strong>{r.name}</strong>
                        {r.description && <p className={styles.meta} style={{ margin: '0.15rem 0 0' }}>{r.description}</p>}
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
                  <h4 className={styles.permissionsPanelTitle}>صلاحيات دور: {editedRole.name}</h4>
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
