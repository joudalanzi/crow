import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { loadDataFromStorage, saveDataToStorage, loadDataFromLocalStorage } from '../utils/appStorage';
import { DEFAULT_ROLE_PERMISSIONS } from '../constants/roles';

const STORAGE_KEY = 'ghuraab_app_data';

const defaultServices = [
  { id: 1, title: 'الفعاليات الافتراضية', desc: 'تنظيم وإدارة الفعاليات الافتراضية والمؤتمرات أونلاين باحترافية.', customImage: '', hasGallery: false, youtube: false },
  { id: 2, title: 'التصوير والتوثيق', desc: 'تصوير وتوثيق احترافي لجميع فعالياتكم.', customImage: '', hasGallery: true, youtube: false },
  { id: 3, title: 'تنظيم المؤتمرات والمعارض', desc: 'تنظيم مؤتمرات ومعارض احترافية من التخطيط حتى التنفيذ والتوثيق، وإدارة الفعاليات المصاحبة بأعلى المعايير.', customImage: '', hasGallery: false, youtube: true },
];

const defaultArticles = [
  { id: 1, title: 'كيف تختار منظم فعاليات ناجح', category: 'نصائح', date: '٢٠٢٤', image: '', snippet: 'نصائح عملية لاختيار شريكك في تنظيم فعاليتك القادمة.', content: '' },
  { id: 2, title: 'أهمية التصوير الاحترافي في الفعاليات', category: 'تصوير', date: '٢٠٢٤', image: '', snippet: 'لماذا التوثيق البصري جزء أساسي من نجاح أي فعالية.', content: '' },
  { id: 3, title: 'من المؤتمر إلى النجاح', category: 'مؤتمرات', date: '٢٠٢٤', image: '', snippet: 'خطوات تنظيم مؤتمر يترك أثراً إيجابياً على الحضور.', content: '' },
];

const defaultBookings = [
  { id: 1, name: 'أحمد محمد', email: 'ahmed@example.com', mobile: '', date: '2025-03-15 إلى 2025-03-15', dateFrom: '2025-03-15', dateTo: '2025-03-15', time: '10:00', subject: 'حفل تخرج', status: 'pending' },
  { id: 2, name: 'سارة علي', email: 'sara@example.com', mobile: '', date: '2025-04-01 إلى 2025-04-01', dateFrom: '2025-04-01', dateTo: '2025-04-01', time: '14:00', subject: 'مؤتمر تقني', status: 'confirmed' },
];

const defaultGalleryImages = [];
const defaultVirtualEventsItems = [];

// تجهيزات/معدات الفعاليات — هيكل محدّث بحقول description/image/departmentId/usageCap
const defaultResources = [
  { id: 'eq-photo-sony-a7',      name: 'كاميرا Sony A7',      description: '', image: '', departmentId: 'dept1', usageCap: {} },
  { id: 'eq-photo-lens-24-70',   name: 'عدسة 24-70',           description: '', image: '', departmentId: 'dept1', usageCap: {} },
  { id: 'eq-photo-lens-50',      name: 'عدسة 50mm',            description: '', image: '', departmentId: 'dept1', usageCap: {} },
  { id: 'eq-photo-led',          name: 'إضاءة LED',             description: '', image: '', departmentId: 'dept1', usageCap: {} },
  { id: 'eq-photo-mic',          name: 'مايك',                  description: '', image: '', departmentId: 'dept1', usageCap: {} },
  { id: 'eq-photo-gimbal',       name: 'جيمبل',                 description: '', image: '', departmentId: 'dept1', usageCap: {} },
  { id: 'eq-photo-batteries',    name: 'بطاريات إضافية',        description: '', image: '', departmentId: 'dept1', usageCap: {} },
  { id: 'eq-editing-machine-1',  name: 'جهاز مونتاج 1',         description: '', image: '', departmentId: 'dept2', usageCap: {} },
  { id: 'eq-editing-machine-2',  name: 'جهاز مونتاج 2',         description: '', image: '', departmentId: 'dept2', usageCap: {} },
  { id: 'eq-editing-premiere',   name: 'اشتراك Premiere',       description: '', image: '', departmentId: 'dept2', usageCap: {} },
  { id: 'eq-editing-ae',         name: 'اشتراك After Effects',  description: '', image: '', departmentId: 'dept2', usageCap: {} },
  { id: 'eq-design-machine',     name: 'جهاز تصميم',            description: '', image: '', departmentId: 'dept3', usageCap: {} },
  { id: 'eq-design-adobe',       name: 'اشتراك Adobe',          description: '', image: '', departmentId: 'dept3', usageCap: {} },
  { id: 'eq-design-canva',       name: 'Canva Pro',             description: '', image: '', departmentId: 'dept3', usageCap: {} },
  { id: 'eq-events-hall-a',      name: 'قاعة A',                description: '', image: '', departmentId: 'dept4', usageCap: {} },
  { id: 'eq-events-sound',       name: 'نظام صوت',              description: '', image: '', departmentId: 'dept4', usageCap: {} },
  { id: 'eq-events-stage-light', name: 'إضاءة مسرح',            description: '', image: '', departmentId: 'dept4', usageCap: {} },
  { id: 'eq-events-hospitality', name: 'فريق ضيافة',            description: '', image: '', departmentId: 'dept4', usageCap: {} },
];

const defaultResourceBookings = [];
const defaultResourceRequests = [];

const defaultDepartments = [
  { id: 'dept1', name: 'التصوير' },
  { id: 'dept2', name: 'المونتاج' },
  { id: 'dept3', name: 'التصميم' },
  { id: 'dept4', name: 'إدارة الفعاليات' },
];

const defaultUsers = [
  { id: '1', username: 'super_admin', password: 'super_admin', role: 'super_admin', name: 'مدير عام (كامل الصلاحيات)', departmentId: null,    mobile: '', email: 'super_admin@gharab.com' },
  { id: '2', username: 'admin',       password: 'admin',       role: 'admin',       name: 'مدير',                        departmentId: null,    mobile: '', email: 'admin@gharab.com' },
  { id: '3', username: 'supervisor',  password: 'supervisor',  role: 'supervisor',  name: 'مشرف',                        departmentId: null,    mobile: '', email: 'supervisor@gharab.com' },
  { id: '4', username: 'employee',    password: 'employee',    role: 'employee',    name: 'موظف',                        departmentId: 'dept1', mobile: '', email: 'employee@gharab.com' },
];

// الأدوار مع صلاحياتها — قابلة للتعديل من واجهة "الأدوار"
const defaultRoles = [
  { id: 'super_admin', name: 'مدير عام',  permissions: { ...DEFAULT_ROLE_PERMISSIONS.super_admin } },
  { id: 'admin',       name: 'مدير',       permissions: { ...DEFAULT_ROLE_PERMISSIONS.admin } },
  { id: 'supervisor',  name: 'مشرف',       permissions: { ...DEFAULT_ROLE_PERMISSIONS.supervisor } },
  { id: 'employee',    name: 'موظف',       permissions: { ...DEFAULT_ROLE_PERMISSIONS.employee } },
];

const defaultTasks = [
  { id: 'task1', name: 'تصوير حفل التخرج', description: 'تصوير وتوثيق حفل التخرج', departmentId: 'dept1', assignedEmployeeId: '4', startDate: '2025-03-15', endDate: '2025-03-15', time: '10:00', status: 'pending', bookingId: 1, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
];

const defaultProductSelections = [];
const defaultTaskComments = [];
const defaultEmployeeRequests = [];
const defaultSupervisorRequests = [];

function getDefaultData() {
  return {
    services: defaultServices,
    articles: defaultArticles,
    bookings: defaultBookings,
    galleryImages: defaultGalleryImages,
    virtualEventsItems: defaultVirtualEventsItems,
    resources: defaultResources,
    resourceBookings: defaultResourceBookings,
    resourceRequests: defaultResourceRequests,
    departments: defaultDepartments,
    users: defaultUsers,
    roles: defaultRoles,
    tasks: defaultTasks,
    productSelections: defaultProductSelections,
    taskComments: defaultTaskComments,
    employeeRequests: defaultEmployeeRequests,
    supervisorRequests: defaultSupervisorRequests,
  };
}

// ترقية المنتجات القديمة (category) إلى الهيكل الجديد (departmentId)
function upgradeResources(resources) {
  const categoryToDept = { photo: 'dept1', editing: 'dept2', design: 'dept3', events: 'dept4' };
  return resources.map((r) => ({
    description: '',
    image: '',
    usageCap: {},
    ...r,
    departmentId: r.departmentId || categoryToDept[r.category] || null,
  }));
}

function mergeLoadedData(parsed) {
  if (!parsed || typeof parsed !== 'object') return getDefaultData();
  const parsedResources = Array.isArray(parsed.resources) ? upgradeResources(parsed.resources) : defaultResources;
  const parsedRoles = Array.isArray(parsed.roles) && parsed.roles.length > 0 ? parsed.roles : defaultRoles;
  return {
    services: Array.isArray(parsed.services) ? parsed.services : defaultServices,
    articles: Array.isArray(parsed.articles) ? parsed.articles : defaultArticles,
    bookings: Array.isArray(parsed.bookings) ? parsed.bookings : defaultBookings,
    galleryImages: Array.isArray(parsed.galleryImages) ? parsed.galleryImages : defaultGalleryImages,
    virtualEventsItems: Array.isArray(parsed.virtualEventsItems) ? parsed.virtualEventsItems : defaultVirtualEventsItems,
    resources: parsedResources.length > 0 ? parsedResources : defaultResources,
    resourceBookings: Array.isArray(parsed.resourceBookings) ? parsed.resourceBookings : defaultResourceBookings,
    resourceRequests: Array.isArray(parsed.resourceRequests) ? parsed.resourceRequests : defaultResourceRequests,
    departments: Array.isArray(parsed.departments) ? parsed.departments : defaultDepartments,
    users: Array.isArray(parsed.users) ? parsed.users : defaultUsers,
    roles: parsedRoles,
    tasks: Array.isArray(parsed.tasks) ? parsed.tasks : defaultTasks,
    productSelections: Array.isArray(parsed.productSelections) ? parsed.productSelections : defaultProductSelections,
    taskComments: Array.isArray(parsed.taskComments) ? parsed.taskComments : defaultTaskComments,
    employeeRequests: Array.isArray(parsed.employeeRequests) ? parsed.employeeRequests : defaultEmployeeRequests,
    supervisorRequests: Array.isArray(parsed.supervisorRequests) ? parsed.supervisorRequests : defaultSupervisorRequests,
  };
}

function sanitizeForStorage(arr, imageKey = 'image') {
  return arr.map((item) => {
    const img = item[imageKey];
    if (typeof img === 'string' && img.startsWith('blob:')) return { ...item, [imageKey]: '' };
    return item;
  });
}

function buildToSave(data) {
  return {
    services: sanitizeForStorage(data.services, 'customImage'),
    articles: sanitizeForStorage(data.articles),
    bookings: data.bookings,
    galleryImages: sanitizeForStorage(data.galleryImages || [], 'url'),
    virtualEventsItems: sanitizeForStorage(data.virtualEventsItems || [], 'image'),
    resources: sanitizeForStorage(data.resources || defaultResources),
    resourceBookings: data.resourceBookings || defaultResourceBookings,
    resourceRequests: data.resourceRequests || defaultResourceRequests,
    departments: data.departments || defaultDepartments,
    users: data.users || defaultUsers,
    roles: data.roles || defaultRoles,
    tasks: data.tasks || defaultTasks,
    productSelections: data.productSelections || defaultProductSelections,
    taskComments: data.taskComments || defaultTaskComments,
    employeeRequests: data.employeeRequests || defaultEmployeeRequests,
    supervisorRequests: data.supervisorRequests || defaultSupervisorRequests,
  };
}

const AppDataContext = createContext(null);

export function AppDataProvider({ children }) {
  const [data, setData] = useState(getDefaultData);
  const initialLoadDone = useRef(false);

  useEffect(() => {
    loadDataFromStorage().then((parsed) => {
      if (parsed) {
        setData(mergeLoadedData(parsed));
      } else {
        const fromLs = loadDataFromLocalStorage();
        if (fromLs) {
          const merged = mergeLoadedData(fromLs);
          setData(merged);
          saveDataToStorage(buildToSave(merged)).catch(() => {});
        }
      }
      initialLoadDone.current = true;
    }).catch(() => {
      initialLoadDone.current = true;
    });
  }, []);

  useEffect(() => {
    if (!initialLoadDone.current) return;
    const toSave = buildToSave(data);
    saveDataToStorage(toSave).catch((err) => {
      if (err?.name === 'QuotaExceededError') {
        console.warn('التخزين ممتلئ. قلّل عدد أو حجم الصور ثم جرّب مرة أخرى.');
      }
    });
  }, [data]);

  const setServices = (fn) => setData((d) => ({ ...d, services: fn(d.services) }));
  const setArticles = (fn) => setData((d) => ({ ...d, articles: fn(d.articles) }));
  const setBookings = (fn) => setData((d) => ({ ...d, bookings: fn(d.bookings) }));
  const setGalleryImages = (fn) => setData((d) => ({ ...d, galleryImages: fn(d.galleryImages || defaultGalleryImages) }));
  const setVirtualEventsItems = (fn) => setData((d) => ({ ...d, virtualEventsItems: fn(d.virtualEventsItems || defaultVirtualEventsItems) }));
  const setResources = (fn) => setData((d) => ({ ...d, resources: fn(d.resources || defaultResources) }));
  const setResourceBookings = (fn) => setData((d) => ({ ...d, resourceBookings: fn(d.resourceBookings || defaultResourceBookings) }));
  const setResourceRequests = (fn) => setData((d) => ({ ...d, resourceRequests: fn(d.resourceRequests || defaultResourceRequests) }));
  const setDepartments = (fn) => setData((d) => ({ ...d, departments: fn(d.departments || defaultDepartments) }));
  const setUsers = (fn) => setData((d) => ({ ...d, users: fn(d.users || defaultUsers) }));
  const setRoles = (fn) => setData((d) => ({ ...d, roles: fn(d.roles || defaultRoles) }));
  const setTasks = (fn) => setData((d) => ({ ...d, tasks: fn(d.tasks || defaultTasks) }));
  const setProductSelections = (fn) => setData((d) => ({ ...d, productSelections: fn(d.productSelections || defaultProductSelections) }));
  const setTaskComments = (fn) => setData((d) => ({ ...d, taskComments: fn(d.taskComments || defaultTaskComments) }));
  const setEmployeeRequests = (fn) => setData((d) => ({ ...d, employeeRequests: fn(d.employeeRequests || defaultEmployeeRequests) }));
  const setSupervisorRequests = (fn) => setData((d) => ({ ...d, supervisorRequests: fn(d.supervisorRequests || defaultSupervisorRequests) }));

  return (
    <AppDataContext.Provider value={{ ...data, setServices, setArticles, setBookings, setGalleryImages, setVirtualEventsItems, setResources, setResourceBookings, setResourceRequests, setDepartments, setUsers, setRoles, setTasks, setProductSelections, setTaskComments, setEmployeeRequests, setSupervisorRequests }}>
      {children}
    </AppDataContext.Provider>
  );
}

export function useAppData() {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error('useAppData must be used within AppDataProvider');
  return ctx;
}
