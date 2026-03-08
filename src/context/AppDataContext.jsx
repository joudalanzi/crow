import React, { createContext, useContext, useState, useEffect } from 'react';

const STORAGE_KEY = 'ghuraab_app_data';

const defaultServices = [
  {
    id: 1,
    title: 'الفعاليات الافتراضية',
    desc: 'تنظيم وإدارة الفعاليات الافتراضية والمؤتمرات أونلاين باحترافية.',
    customImage: '',
    hasGallery: false,
    youtube: false,
  },
  {
    id: 2,
    title: 'التصوير والتوثيق',
    desc: 'تصوير وتوثيق احترافي لجميع فعالياتكم.',
    customImage: '',
    hasGallery: true,
    youtube: false,
  },
  {
    id: 3,
    title: 'تنظيم المؤتمرات والمعارض',
    desc: 'تنظيم مؤتمرات ومعارض احترافية من التخطيط حتى التنفيذ والتوثيق، وإدارة الفعاليات المصاحبة بأعلى المعايير.',
    customImage: '',
    hasGallery: false,
    youtube: true,
  },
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

// تجهيزات/معدات الفعاليات مقسمة حسب الأقسام
const defaultResources = [
  // قسم التصوير
  { id: 'eq-photo-sony-a7', name: 'كاميرا Sony A7', category: 'photo' },
  { id: 'eq-photo-lens-24-70', name: 'عدسة 24-70', category: 'photo' },
  { id: 'eq-photo-lens-50', name: 'عدسة 50mm', category: 'photo' },
  { id: 'eq-photo-led', name: 'إضاءة LED', category: 'photo' },
  { id: 'eq-photo-mic', name: 'مايك', category: 'photo' },
  { id: 'eq-photo-gimbal', name: 'جيمبل', category: 'photo' },
  { id: 'eq-photo-batteries', name: 'بطاريات إضافية', category: 'photo' },
  // قسم المونتاج
  { id: 'eq-editing-machine-1', name: 'جهاز مونتاج 1', category: 'editing' },
  { id: 'eq-editing-machine-2', name: 'جهاز مونتاج 2', category: 'editing' },
  { id: 'eq-editing-premiere', name: 'اشتراك Premiere', category: 'editing' },
  { id: 'eq-editing-ae', name: 'اشتراك After Effects', category: 'editing' },
  // قسم التصميم
  { id: 'eq-design-machine', name: 'جهاز تصميم', category: 'design' },
  { id: 'eq-design-adobe', name: 'اشتراك Adobe', category: 'design' },
  { id: 'eq-design-canva', name: 'Canva Pro', category: 'design' },
  // إدارة الفعاليات
  { id: 'eq-events-hall-a', name: 'قاعة A', category: 'events' },
  { id: 'eq-events-sound', name: 'نظام صوت', category: 'events' },
  { id: 'eq-events-stage-light', name: 'إضاءة مسرح', category: 'events' },
  { id: 'eq-events-hospitality', name: 'فريق ضيافة', category: 'events' },
];

// حجوزات الموارد المرتبطة بالحجوزات الرئيسية
const defaultResourceBookings = [];

// طلبات موارد خارجية عندما لا يتوفر مورد داخلي
const defaultResourceRequests = [];

// --- Project & Task Management ---
const defaultDepartments = [
  { id: 'dept1', name: 'التصوير' },
  { id: 'dept2', name: 'المونتاج' },
  { id: 'dept3', name: 'التصميم' },
  { id: 'dept4', name: 'إدارة الفعاليات' },
];

// حساب مستقل لكل دور — مدير عام فوق الكل وله قسم الصلاحيات
const defaultUsers = [
  { id: '1', username: 'super_admin', password: 'super_admin', role: 'super_admin', name: 'مدير عام (كامل الصلاحيات)', departmentId: null },
  { id: '2', username: 'admin', password: 'admin', role: 'admin', name: 'مدير', departmentId: null },
  { id: '3', username: 'supervisor', password: 'supervisor', role: 'supervisor', name: 'مشرف', departmentId: null },
  { id: '4', username: 'employee', password: 'employee', role: 'employee', name: 'موظف', departmentId: 'dept1' },
];

const defaultTasks = [
  {
    id: 'task1',
    name: 'تصوير حفل التخرج',
    description: 'تصوير وتوثيق حفل التخرج',
    departmentId: 'dept1',
    assignedEmployeeId: '4',
    startDate: '2025-03-15',
    endDate: '2025-03-15',
    time: '10:00',
    status: 'pending',
    bookingId: 1,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];
const defaultProductSelections = []; // { id, taskId, productId, startDate, endDate }
const defaultTaskComments = []; // { id, taskId, userId, comment, isPrivate, createdAt }
const defaultEmployeeRequests = []; // { id, taskId, type: 'missing_product'|'product_booked', productId?, message, status, createdAt }

function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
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
        tasks: defaultTasks,
        productSelections: defaultProductSelections,
        taskComments: defaultTaskComments,
        employeeRequests: defaultEmployeeRequests,
      };
    }
    const parsed = JSON.parse(raw);
    const services = Array.isArray(parsed.services) && parsed.services.length > 0
      ? parsed.services
      : defaultServices;
    const galleryImages = Array.isArray(parsed.galleryImages) && parsed.galleryImages.length > 0 ? parsed.galleryImages : defaultGalleryImages;
    const virtualEventsItems = Array.isArray(parsed.virtualEventsItems) ? parsed.virtualEventsItems : defaultVirtualEventsItems;
    const parsedResources = Array.isArray(parsed.resources) ? parsed.resources : [];
    const hasNewCategories = parsedResources.some((r) => ['photo', 'editing', 'design', 'events'].includes(r?.category));
    const resources = hasNewCategories && parsedResources.length > 0 ? parsedResources : defaultResources;
    const resourceBookings = Array.isArray(parsed.resourceBookings) ? parsed.resourceBookings : defaultResourceBookings;
    const resourceRequests = Array.isArray(parsed.resourceRequests) ? parsed.resourceRequests : defaultResourceRequests;
    const departments = Array.isArray(parsed.departments) && parsed.departments.length > 0 ? parsed.departments : defaultDepartments;
    const users = Array.isArray(parsed.users) && parsed.users.length > 0 ? parsed.users : defaultUsers;
    const tasks = Array.isArray(parsed.tasks) ? parsed.tasks : defaultTasks;
    const productSelections = Array.isArray(parsed.productSelections) ? parsed.productSelections : defaultProductSelections;
    const taskComments = Array.isArray(parsed.taskComments) ? parsed.taskComments : defaultTaskComments;
    const employeeRequests = Array.isArray(parsed.employeeRequests) ? parsed.employeeRequests : defaultEmployeeRequests;
    return {
      services,
      articles: Array.isArray(parsed.articles) ? parsed.articles : defaultArticles,
      bookings: Array.isArray(parsed.bookings) ? parsed.bookings : defaultBookings,
      galleryImages,
      virtualEventsItems,
      resources,
      resourceBookings,
      resourceRequests,
      departments,
      users,
      tasks,
      productSelections,
      taskComments,
      employeeRequests,
    };
  } catch (_) {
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
      tasks: defaultTasks,
      productSelections: defaultProductSelections,
      taskComments: defaultTaskComments,
      employeeRequests: defaultEmployeeRequests,
    };
  }
}

function sanitizeForStorage(arr, imageKey = 'image') {
  return arr.map((item) => {
    const img = item[imageKey];
    if (typeof img === 'string' && img.startsWith('blob:')) return { ...item, [imageKey]: '' };
    return item;
  });
}

function saveData(data) {
  try {
    const toSave = {
      services: sanitizeForStorage(data.services, 'customImage'),
      articles: sanitizeForStorage(data.articles),
      bookings: data.bookings,
      galleryImages: sanitizeForStorage(data.galleryImages || [], 'url'),
      virtualEventsItems: sanitizeForStorage(data.virtualEventsItems || [], 'image'),
      resources: data.resources || defaultResources,
      resourceBookings: data.resourceBookings || defaultResourceBookings,
      resourceRequests: data.resourceRequests || defaultResourceRequests,
      departments: data.departments || defaultDepartments,
      users: data.users || defaultUsers,
      tasks: data.tasks || defaultTasks,
      productSelections: data.productSelections || defaultProductSelections,
      taskComments: data.taskComments || defaultTaskComments,
      employeeRequests: data.employeeRequests || defaultEmployeeRequests,
    };
    const str = JSON.stringify(toSave);
    localStorage.setItem(STORAGE_KEY, str);
  } catch (err) {
    if (err?.name === 'QuotaExceededError' || err?.code === 22) {
      console.warn('التخزين المحلي ممتلئ. قلّل عدد أو حجم الصور ثم جرّب مرة أخرى.');
    }
  }
}

const AppDataContext = createContext(null);

export function AppDataProvider({ children }) {
  const [data, setData] = useState(loadData);

  useEffect(() => {
    saveData(data);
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
  const setTasks = (fn) => setData((d) => ({ ...d, tasks: fn(d.tasks || defaultTasks) }));
  const setProductSelections = (fn) => setData((d) => ({ ...d, productSelections: fn(d.productSelections || defaultProductSelections) }));
  const setTaskComments = (fn) => setData((d) => ({ ...d, taskComments: fn(d.taskComments || defaultTaskComments) }));
  const setEmployeeRequests = (fn) => setData((d) => ({ ...d, employeeRequests: fn(d.employeeRequests || defaultEmployeeRequests) }));

  return (
    <AppDataContext.Provider value={{ ...data, setServices, setArticles, setBookings, setGalleryImages, setVirtualEventsItems, setResources, setResourceBookings, setResourceRequests, setDepartments, setUsers, setTasks, setProductSelections, setTaskComments, setEmployeeRequests }}>
      {children}
    </AppDataContext.Provider>
  );
}

export function useAppData() {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error('useAppData must be used within AppDataProvider');
  return ctx;
}
