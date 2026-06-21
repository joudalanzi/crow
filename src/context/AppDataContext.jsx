import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { loadDataFromStorage, saveDataToStorage, loadDataFromLocalStorage } from '../utils/appStorage';
import { DEFAULT_ROLE_PERMISSIONS } from '../constants/roles';
import { publicApi, adminApi, supervisorApi, employeeApi, getToken, storagePublicUrl } from '../utils/api';
import { mapApiHomeHero } from '../constants/homeContent';
import { mapApiSocialMedia } from '../constants/socialMediaContent';
import {
  loadCachedHomeHero,
  saveCachedHomeHero,
  loadCachedSocialMedia,
  saveCachedSocialMedia,
} from '../utils/publicContentCache';
import { mapApiAbout, DEFAULT_ABOUT } from '../constants/aboutContent';
import { mapApiContact, DEFAULT_CONTACT } from '../constants/contactContent';
import { mapApiServicesSection, DEFAULT_SERVICES_SECTION } from '../constants/servicesSection';
import { mapApiWhyUs, DEFAULT_WHY_US } from '../constants/whyUsContent';
import { mapApiBlogSection, DEFAULT_BLOG_SECTION } from '../constants/blogSection';
import { bookingStatusFromApi } from '../utils/bookingStatusBridge';
import { mapApiEmployeeRecord, needsDepartmentSupervisorList } from '../utils/userRoles';
import { useAuth } from './AuthContext';

// ─── دوال تحويل بيانات API → فرونت إند ──────────────────────────────
function mapApiService(s) {
  return { id: s.id, title: s.title || s.name || '', desc: s.description || '', customImage: s.image || '', hasGallery: false, youtube: s.youtube && typeof s.youtube === 'string' ? s.youtube : '' };
}
function mapApiBlog(p) {
  return { id: p.id, title: p.title || '', category: p.category || '', date: p.published_at ? String(new Date(p.published_at).getFullYear()) : '', image: p.image || '', snippet: p.excerpt || p.snippet || '', content: p.content || '', slug: p.slug || '' };
}
// تحويل أي تاريخ من API إلى yyyy-MM-dd فقط (مطلوب لـ input type="date")
function toDateOnly(val) {
  if (!val) return '';
  const s = String(val);
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}
export function mapApiBooking(b) {
  const from = toDateOnly(b.preferred_date || b.dateFrom || '');
  const to = toDateOnly(b.end_date || b.dateTo || '');
  const dateStr =
    b.date ||
    (from ? (to && to !== from ? `${from} إلى ${to}` : from) : '');
  const updatedAt =
    b.updated_at != null
      ? typeof b.updated_at === 'string'
        ? b.updated_at
        : new Date(b.updated_at).toISOString()
      : null;
  const updater =
    b.last_updater ?? b.lastUpdater ?? (b.updated_by_user && typeof b.updated_by_user === 'object' ? b.updated_by_user : null);
  const updatedByName =
    (typeof updater?.name === 'string' && updater.name.trim()) ||
    (typeof b.updated_by_name === 'string' && b.updated_by_name.trim()) ||
    '';
  const employeeCompletedAt =
    b.employee_completed_at != null
      ? typeof b.employee_completed_at === 'string'
        ? b.employee_completed_at
        : new Date(b.employee_completed_at).toISOString()
      : null;
  return {
    id: String(b.id),
    name: b.name || '',
    email: b.email || '',
    mobile: b.phone || '',
    subject: b.event_type || b.subject || '',
    date: dateStr,
    dateFrom: from,
    dateTo: to || from,
    time: b.time || '',
    status: bookingStatusFromApi(b.status || 'pending'),
    message: b.message || '',
    lastActivity: b.last_activity ?? b.lastActivity ?? null,
    updatedAt,
    updatedByName,
    employeeCompletedAt,
  };
}
function mapApiDepartment(d) {
  return {
    id: String(d.id),
    name: d.name || '',
    supervisorId: d.supervisor_id != null ? String(d.supervisor_id) : null,
    supervisorName: d.supervisor_name || '',
  };
}
function mapApiEmployee(e, roles = []) {
  return mapApiEmployeeRecord(e, roles);
}
function mapApiProduct(p) {
  const raw = p.image || '';
  const img = typeof raw === 'string' && raw ? storagePublicUrl(raw) : '';
  const qty = parseInt(String(p.quantity ?? '1'), 10);
  return {
    id: String(p.id),
    name: p.name || '',
    description: p.description || '',
    image: img,
    departmentId: p.department_id ? String(p.department_id) : null,
    quantity: Number.isFinite(qty) && qty >= 1 ? qty : 1,
    usageCap: {},
  };
}
export function mapApiTask(t) {
  const fromEmployees = Array.isArray(t.employees) ? t.employees.map((e) => String(e.id)) : [];
  const employeeSchedules = {};
  if (Array.isArray(t.employee_schedules)) {
    for (const row of t.employee_schedules) {
      const id = row.employee_id != null ? String(row.employee_id) : '';
      if (!id) continue;
      employeeSchedules[id] = {
        startDate: toDateOnly(row.start_date) || '',
        endDate: toDateOnly(row.end_date) || '',
        time: row.time || '',
        timeEnd: row.time_end || '',
      };
    }
  }
  if (Object.keys(employeeSchedules).length === 0 && Array.isArray(t.employees)) {
    for (const e of t.employees) {
      const p = e.pivot || {};
      employeeSchedules[String(e.id)] = {
        startDate: toDateOnly(p.start_date) || '',
        endDate: toDateOnly(p.end_date) || '',
        time: p.time || '',
        timeEnd: p.time_end || '',
      };
    }
  }
  return {
    id: String(t.id),
    name: t.name || '',
    description: t.description || '',
    bookingId: t.booking_id != null ? String(t.booking_id) : null,
    projectId: t.project_id != null ? String(t.project_id) : null,
    departmentId: null,
    assignedEmployeeId: t.employee_id != null ? String(t.employee_id) : null,
    assignedEmployeeIds: fromEmployees.length ? fromEmployees : (t.employee_id != null ? [String(t.employee_id)] : []),
    employeeSchedules,
    startDate: toDateOnly(t.start_date) || '',
    endDate: toDateOnly(t.end_date) || '',
    time: t.time || '',
    timeEnd: t.time_end || '',
    status: t.status || 'pending',
    createdAt: t.created_at,
    updatedAt: t.updated_at,
  };
}
function attachmentPublicUrl(a) {
  if (a.url) return a.url;
  const path = typeof a.path === 'string' ? a.path.replace(/\\/g, '/').trim() : '';
  if (!path) return a.data || '';
  return storagePublicUrl(path);
}

export function mapApiComment(c) {
  const taskId = c.task_id != null ? String(c.task_id) : (c.project_id != null ? String(c.project_id) : null);
  const rawAtt = Array.isArray(c.attachments) ? c.attachments : [];
  const attachments = rawAtt.map((a) => {
    const href = attachmentPublicUrl(a);
    return {
      name: a.name || '',
      type: a.mime || a.type || '',
      data: href,
      url: href,
    };
  });
  return {
    id: String(c.id),
    taskId,
    userId: c.user_id != null ? String(c.user_id) : (c.employee_id != null ? String(c.employee_id) : ''),
    comment: c.body || '',
    attachments,
    isPrivate: true,
    createdAt: c.created_at || new Date().toISOString(),
    fromServer: true,
  };
}
export function mapApiSupportRequest(sr) {
  const ctx = sr.event_context || {};
  const legacy = sr.status || '';
  const wfRaw = sr.workflow_status != null ? String(sr.workflow_status).trim() : '';
  const workflowFromApi = wfRaw || null;
  const workflowStatus =
    workflowFromApi ||
    (legacy === 'in_progress'
      ? 'pending_admin'
      : legacy === 'closed'
        ? 'closed'
        : legacy === 'resolved'
          ? 'awaiting_supervisor_delivery'
          : 'pending_supervisor');
  return {
    id: String(sr.id),
    taskId: sr.task_id != null ? String(sr.task_id) : '',
    type: sr.request_type || 'missing_product',
    productId: sr.product_id != null ? String(sr.product_id) : '',
    productName: sr.product?.name || sr.title || '',
    title: sr.title || '',
    message: sr.description || sr.title || '',
    workflowStatus,
    status: sr.status || 'pending',
    adminDecision: sr.admin_decision || null,
    adminMessage: sr.admin_message || '',
    superAdminMessage: sr.super_admin_message || '',
    supervisorToEmployeeMessage: sr.supervisor_to_employee_message || '',
    eventHeadline: ctx.headline || '',
    eventSubtitle: ctx.subtitle || '',
    createdAt: sr.created_at || new Date().toISOString(),
    updatedAt: sr.updated_at || sr.created_at || null,
    resolvedAt: sr.responded_at || null,
    closedAt: sr.closed_at || null,
    forwardedToAdminAt: sr.forwarded_to_admin_at || null,
    notifiedEmployeeAt: sr.notified_employee_at || null,
    employee: sr.employee || null,
  };
}
function mapApiProductBooking(pb) {
  const startStr = pb.start_date ? String(pb.start_date) : '';
  const endStr = pb.end_date ? String(pb.end_date) : '';
  return {
    id: String(pb.id),
    taskId: pb.task_id != null ? String(pb.task_id) : '',
    productId: pb.product_id != null ? String(pb.product_id) : '',
    quantity: pb.quantity_reserved ?? 1,
    startDate: toDateOnly(startStr),
    startTime: startStr && startStr.length > 10 ? startStr.slice(11, 16) : '',
    endDate: toDateOnly(endStr),
    endTime: endStr && endStr.length > 10 ? endStr.slice(11, 16) : '',
    status: pb.status || 'reserved',
    createdAt: pb.created_at || null,
    updatedAt: pb.updated_at || null,
  };
}

const STORAGE_KEY = 'ghuraab_app_data';

const defaultServices = [
  { id: 1, title: 'الفعاليات الافتراضية', desc: 'تنظيم وإدارة الفعاليات الافتراضية والمؤتمرات أونلاين باحترافية.', customImage: '', hasGallery: false, youtube: '' },
  { id: 2, title: 'التصوير والتوثيق', desc: 'تصوير وتوثيق احترافي لجميع فعالياتكم.', customImage: '', hasGallery: true, youtube: '' },
  { id: 3, title: 'تنظيم المؤتمرات والمعارض', desc: 'تنظيم مؤتمرات ومعارض احترافية من التخطيط حتى التنفيذ والتوثيق، وإدارة الفعاليات المصاحبة بأعلى المعايير.', customImage: '', hasGallery: false, youtube: '' },
];

const defaultArticles = [
  { id: 1, title: 'كيف تختار منظم فعاليات ناجح', category: 'نصائح', date: '٢٠٢٤', image: '', snippet: 'نصائح عملية لاختيار شريكك في تنظيم فعاليتك القادمة.', content: '' },
  { id: 2, title: 'أهمية التصوير الاحترافي في الفعاليات', category: 'تصوير', date: '٢٠٢٤', image: '', snippet: 'لماذا التوثيق البصري جزء أساسي من نجاح أي فعالية.', content: '' },
  { id: 3, title: 'من المؤتمر إلى النجاح', category: 'مؤتمرات', date: '٢٠٢٤', image: '', snippet: 'خطوات تنظيم مؤتمر يترك أثراً إيجابياً على الحضور.', content: '' },
];

const defaultBookings = [
  { id: 1, name: 'أحمد محمد', email: 'ahmed@example.com', mobile: '', date: '2025-03-15 إلى 2025-03-15', dateFrom: '2025-03-15', dateTo: '2025-03-15', time: '10:00', subject: 'حفل تخرج', status: 'pending' },
  { id: 2, name: 'سارة علي', email: 'sara@example.com', mobile: '', date: '2025-04-01 إلى 2025-04-01', dateFrom: '2025-04-01', dateTo: '2025-04-01', time: '14:00', subject: 'مؤتمر تقني', status: 'completed' },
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
  { id: 'task1', name: 'تصوير حفل التخرج', description: 'تصوير وتوثيق حفل التخرج', departmentId: 'dept1', assignedEmployeeId: '4', startDate: '2025-03-15', endDate: '2025-03-15', time: '10:00', status: 'pending', bookingId: 1, projectId: null, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
];

const defaultProductSelections = [];
const defaultTaskComments = [];
const defaultSupportRequests = [];
const defaultProjectActivityLogById = {};
const defaultBookingServiceOptions = [];

/** سجل «آخر تحديث للمشروع» لكل حجز — يُحفظ محلياً */
const MAX_PROJECT_ACTIVITY_PERSIST = 60;

function normalizeProjectActivityLog(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out = {};
  for (const [bookingId, list] of Object.entries(raw)) {
    if (!Array.isArray(list)) continue;
    const cleaned = list
      .filter((e) => e && typeof e === 'object' && typeof e.at === 'string')
      .map((e) => ({
        at: e.at,
        byName: typeof e.byName === 'string' ? e.byName : '—',
        changes: Array.isArray(e.changes) ? e.changes : [],
        optimistic: Boolean(e.optimistic),
      }))
      .slice(0, MAX_PROJECT_ACTIVITY_PERSIST);
    if (cleaned.length) out[String(bookingId)] = cleaned;
  }
  return out;
}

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
    supportRequests: defaultSupportRequests,
    projectActivityLogById: defaultProjectActivityLogById,
    bookingServiceOptions: defaultBookingServiceOptions,
  };
}

// ترقية المنتجات القديمة (category) إلى الهيكل الجديد (departmentId)
function upgradeResources(resources) {
  const categoryToDept = { photo: 'dept1', editing: 'dept2', design: 'dept3', events: 'dept4' };
  return resources.map((r) => {
    const q = parseInt(String(r.quantity ?? '1'), 10);
    const quantity = Number.isFinite(q) && q >= 1 ? q : 1;
    return {
      description: '',
      image: '',
      usageCap: {},
      ...r,
      departmentId: r.departmentId || categoryToDept[r.category] || null,
      quantity,
    };
  });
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
    supportRequests: Array.isArray(parsed.supportRequests) && parsed.supportRequests.length
      ? parsed.supportRequests
      : Array.isArray(parsed.employeeRequests) && parsed.employeeRequests.length
        ? parsed.employeeRequests
        : defaultSupportRequests,
    projectActivityLogById: normalizeProjectActivityLog(parsed.projectActivityLogById),
    bookingServiceOptions: Array.isArray(parsed.bookingServiceOptions) ? parsed.bookingServiceOptions : defaultBookingServiceOptions,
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
    supportRequests: data.supportRequests || defaultSupportRequests,
    projectActivityLogById: normalizeProjectActivityLog(data.projectActivityLogById),
    bookingServiceOptions: data.bookingServiceOptions || defaultBookingServiceOptions,
  };
}

const AppDataContext = createContext(null);

export function AppDataProvider({ children }) {
  const [data, setData] = useState(getDefaultData);
  const [seoByPage, setSeoByPage] = useState({});
  const [seoReady, setSeoReady] = useState(false);
  const [homeHero, setHomeHero] = useState(() => mapApiHomeHero(loadCachedHomeHero()));
  const [homeReady, setHomeReady] = useState(false);
  const [aboutContent, setAboutContent] = useState(DEFAULT_ABOUT);
  const [aboutReady, setAboutReady] = useState(false);
  const [servicesSection, setServicesSection] = useState(DEFAULT_SERVICES_SECTION);
  const [servicesSectionReady, setServicesSectionReady] = useState(false);
  const [whyUsContent, setWhyUsContent] = useState(DEFAULT_WHY_US);
  const [whyUsReady, setWhyUsReady] = useState(false);
  const [blogSection, setBlogSection] = useState(DEFAULT_BLOG_SECTION);
  const [blogSectionReady, setBlogSectionReady] = useState(false);
  const [contactContent, setContactContent] = useState(DEFAULT_CONTACT);
  const [contactReady, setContactReady] = useState(false);
  const [socialMediaContent, setSocialMediaContent] = useState(() => mapApiSocialMedia(loadCachedSocialMedia()));
  const [socialMediaReady, setSocialMediaReady] = useState(false);
  const initialLoadDone = useRef(false);
  const auth = useAuth();
  const hasPermission = auth?.hasPermission ?? (() => false);
  const role = auth?.user?.role ?? auth?.role ?? '';

  useEffect(() => {
    // جلب البيانات من الـ API أولاً ثم دمجها مع المحلية
    const loadAll = async () => {
      let parsed = null;
      try { parsed = await loadDataFromStorage(); } catch (_) {}
      const fromLs = loadDataFromLocalStorage();
      const merged = mergeLoadedData(parsed || fromLs);
      setData(merged);
      if (!parsed && fromLs) saveDataToStorage(buildToSave(merged)).catch(() => {});

      const [
        servicesRes,
        gRes,
        vRes,
        blogRes,
        seoRes,
        homeRes,
        aboutRes,
        whyUsRes,
        blogSecRes,
        contactRes,
        socialRes,
        bookingServicesRes,
      ] = await Promise.allSettled([
        publicApi.services(),
        publicApi.galleryImages(),
        publicApi.serviceEventImages(),
        publicApi.blog(1),
        publicApi.seoAll(),
        publicApi.home(),
        publicApi.about(),
        publicApi.whyUs(),
        publicApi.blogSection(),
        publicApi.contactSection(),
        publicApi.socialMedia(),
        publicApi.bookingServices(),
      ]);

      if (servicesRes.status === 'fulfilled') {
        const res = servicesRes.value;
        const list = res?.data || res;
        if (Array.isArray(list)) {
          setData((d) => ({ ...d, services: list.map(mapApiService) }));
        }
        if (res?.section) {
          setServicesSection(mapApiServicesSection(res.section));
        }
      }
      setServicesSectionReady(true);

      if (gRes.status === 'fulfilled') {
        const list = gRes.value?.data || gRes.value;
        if (Array.isArray(list)) {
          setData((d) => ({ ...d, galleryImages: list.map((x) => ({ id: x.id, url: x.url || x.path || '' })) }));
        }
      }

      if (vRes.status === 'fulfilled') {
        const list = vRes.value?.data || vRes.value;
        if (Array.isArray(list)) {
          setData((d) => ({
            ...d,
            virtualEventsItems: list.map((x) => ({
              id: x.id,
              title: x.title || '',
              image: x.url || x.path || '',
              serviceId: x.service_id != null ? String(x.service_id) : null,
            })),
          }));
        }
      }

      if (blogRes.status === 'fulfilled') {
        const posts = blogRes.value?.data || blogRes.value;
        if (Array.isArray(posts) && posts.length > 0) {
          setData((d) => ({ ...d, articles: posts.map(mapApiBlog) }));
        }
      }

      if (seoRes.status === 'fulfilled' && seoRes.value?.data && typeof seoRes.value.data === 'object') {
        setSeoByPage(seoRes.value.data);
      }
      setSeoReady(true);

      if (homeRes.status === 'fulfilled' && homeRes.value?.hero) {
        const hero = mapApiHomeHero(homeRes.value.hero);
        setHomeHero(hero);
        saveCachedHomeHero(hero);
      }
      setHomeReady(true);

      if (aboutRes.status === 'fulfilled' && aboutRes.value && typeof aboutRes.value === 'object') {
        setAboutContent(mapApiAbout(aboutRes.value));
      }
      setAboutReady(true);

      if (whyUsRes.status === 'fulfilled' && whyUsRes.value && typeof whyUsRes.value === 'object') {
        setWhyUsContent(mapApiWhyUs(whyUsRes.value));
      }
      setWhyUsReady(true);

      if (blogSecRes.status === 'fulfilled' && blogSecRes.value && typeof blogSecRes.value === 'object') {
        setBlogSection(mapApiBlogSection(blogSecRes.value));
      }
      setBlogSectionReady(true);

      if (contactRes.status === 'fulfilled' && contactRes.value && typeof contactRes.value === 'object') {
        setContactContent(mapApiContact(contactRes.value));
      }
      setContactReady(true);

      if (socialRes.status === 'fulfilled' && socialRes.value && typeof socialRes.value === 'object') {
        const social = mapApiSocialMedia(socialRes.value);
        setSocialMediaContent(social);
        saveCachedSocialMedia(social);
      }
      setSocialMediaReady(true);

      if (bookingServicesRes.status === 'fulfilled') {
        const list = bookingServicesRes.value?.data ?? (Array.isArray(bookingServicesRes.value) ? bookingServicesRes.value : []);
        if (Array.isArray(list)) {
          setData((d) => ({ ...d, bookingServiceOptions: list }));
        }
      }

      initialLoadDone.current = true;
    };
    loadAll();
  }, []);

  useEffect(() => {
    if (!initialLoadDone.current) return;
    const timer = setTimeout(() => {
      const toSave = buildToSave(data);
      saveDataToStorage(toSave).catch((err) => {
        if (err?.name === 'QuotaExceededError') {
          console.warn('التخزين ممتلئ. قلّل عدد أو حجم الصور ثم جرّب مرة أخرى.');
        }
      });
    }, 500);
    return () => clearTimeout(timer);
  }, [data]);

  /** تحديث قائمة المشاريع (الحجوزات) فقط — أسرع من refreshFromAPI الكامل بعد حفظ مشروع. */
  const refreshBookingsFromAPI = useCallback(async (opts = {}) => {
    const tokenData = getToken();
    if (!tokenData?.token) return;
    if (typeof window !== 'undefined' && window.location.pathname.includes('/admin/login')) return;
    if (
      !hasPermission('bookings.view') &&
      !hasPermission('bookings.viewAssigned') &&
      !hasPermission('bookings.registry')
    ) {
      return;
    }
    try {
      const wantsRegistryScope = !!opts?.forRegistry;
      const canRegistry = hasPermission('bookings.registry');
      const bookingsRes = await adminApi.bookings({
        perPage: 200,
        page: 1,
        forRegistry: wantsRegistryScope && canRegistry,
      });
      const bList = bookingsRes?.data ?? (Array.isArray(bookingsRes) ? bookingsRes : []);
      if (Array.isArray(bList)) {
        setData((d) => ({ ...d, bookings: bList.map(mapApiBooking) }));
      }
    } catch (_) {}
  }, [hasPermission]);

  // تحديث البيانات من API — يُستدعى من الداشبورد فقط لمن لديه صلاحية (مثلاً bookings.view)
  // الطلبات المستقلة تُنفَّذ بالتوازي؛ المحتوى العام (خدمات/مدونة) يُحمَّل عند فتح التطبيق فقط.
  const refreshFromAPI = useCallback(async () => {
    const tokenData = getToken();
    if (!tokenData?.token) return;
    if (typeof window !== 'undefined' && window.location.pathname.includes('/admin/login')) return;

    const canViewBookings =
      hasPermission('bookings.view') ||
      hasPermission('bookings.viewAssigned') ||
      hasPermission('bookings.registry');

    const canFetchEmployeesFromAdmin =
      role === 'super_admin' ||
      hasPermission('users.view') ||
      needsDepartmentSupervisorList(hasPermission);

    const shouldFetchRoles =
      canFetchEmployeesFromAdmin &&
      (role === 'super_admin' ||
        hasPermission('permissions.edit') ||
        hasPermission('users.view') ||
        needsDepartmentSupervisorList(hasPermission));

    const fetchBookings = async () => {
      if (!canViewBookings) return;
      try {
        const bookingsRes = await adminApi.bookings({ perPage: 200, page: 1 });
        const bList = bookingsRes?.data ?? (Array.isArray(bookingsRes) ? bookingsRes : []);
        if (Array.isArray(bList)) {
          setData((d) => ({ ...d, bookings: bList.map(mapApiBooking) }));
        }
      } catch (_) {}
    };

    const fetchDepartments = async () => {
      if (role !== 'super_admin' && !hasPermission('departments.view')) return;
      try {
        const depsRes = await adminApi.departments();
        const dList = depsRes?.data || (Array.isArray(depsRes) ? depsRes : []);
        if (Array.isArray(dList)) setData((d) => ({ ...d, departments: dList.map(mapApiDepartment) }));
      } catch (_) {}
    };

    const fetchRolesAndEmployees = async () => {
      let rolesForEmployees = [];
      if (shouldFetchRoles || role === 'super_admin' || hasPermission('permissions.edit')) {
        try {
          const rolesRes = await adminApi.roles();
          const rList = rolesRes?.data ?? (Array.isArray(rolesRes) ? rolesRes : []);
          if (Array.isArray(rList) && rList.length > 0) {
            rolesForEmployees = rList;
            setData((d) => ({ ...d, roles: rList }));
          }
        } catch (_) {}
      }
      if (!canFetchEmployeesFromAdmin) return;
      try {
        const empsRes = await adminApi.employees({ all: true });
        const eList = empsRes?.data || (Array.isArray(empsRes) ? empsRes : []);
        if (Array.isArray(eList)) {
          setData((d) => ({
            ...d,
            users: eList.map((emp) =>
              mapApiEmployee(emp, rolesForEmployees.length ? rolesForEmployees : d.roles || [])
            ),
          }));
        }
      } catch (_) {}
    };

    const fetchSupervisorDirectory = async () => {
      if (role !== 'supervisor') return;
      try {
        const depsRes = await supervisorApi.directoryDepartments();
        const list = depsRes?.data || depsRes;
        if (Array.isArray(list)) setData((d) => ({ ...d, departments: list.map(mapApiDepartment) }));
      } catch (_) {}
      if (canFetchEmployeesFromAdmin) return;
      try {
        const empsRes = await supervisorApi.directoryEmployees();
        const list = empsRes?.data || empsRes;
        if (Array.isArray(list)) {
          setData((d) => ({
            ...d,
            users: list.map((emp) => mapApiEmployee(emp, d.roles || [])),
          }));
        }
      } catch (_) {}
    };

    const fetchProducts = async () => {
      if (role !== 'super_admin' && !hasPermission('products.view')) return;
      try {
        const prodsRes = await adminApi.products();
        const pList = prodsRes?.data || (Array.isArray(prodsRes) ? prodsRes : []);
        if (Array.isArray(pList)) setData((d) => ({ ...d, resources: pList.map(mapApiProduct) }));
      } catch (_) {}
    };

    const fetchTasksAndComments = async () => {
      if (hasPermission('tasks.edit')) {
        try {
          const [tasksRes, commentsRes] = await Promise.all([
            adminApi.tasks(200),
            adminApi.comments(200),
          ]);
          const tList = tasksRes?.data ?? (Array.isArray(tasksRes) ? tasksRes : []);
          if (Array.isArray(tList)) {
            setData((d) => ({ ...d, tasks: tList.map(mapApiTask) }));
          }
          const cList = commentsRes?.data ?? (Array.isArray(commentsRes) ? commentsRes : []);
          if (Array.isArray(cList)) {
            setData((d) => {
              const incoming = cList.map(mapApiComment);
              const incomingIds = new Set(incoming.map((c) => String(c.id)));
              const prev = d.taskComments || [];
              const localOnly = prev.filter((c) => c.fromServer === false && !incomingIds.has(String(c.id)));
              return { ...d, taskComments: [...incoming, ...localOnly] };
            });
          }
        } catch (_) {}
        return;
      }
      if (
        (hasPermission('bookings.view') || hasPermission('bookings.viewAssigned')) &&
        !hasPermission('tasks.edit') &&
        (role === 'employee' || !hasPermission('users.view'))
      ) {
        try {
          const [tasksRes, ecRes] = await Promise.all([
            employeeApi.tasks(200),
            employeeApi.allTaskComments(),
          ]);
          const tList = tasksRes?.data ?? (Array.isArray(tasksRes) ? tasksRes : []);
          if (Array.isArray(tList)) {
            setData((d) => ({ ...d, tasks: tList.map(mapApiTask) }));
          }
          const cList = ecRes?.data ?? (Array.isArray(ecRes) ? ecRes : []);
          if (Array.isArray(cList)) {
            setData((d) => {
              const incoming = cList.map(mapApiComment);
              const incomingIds = new Set(incoming.map((c) => String(c.id)));
              const prev = d.taskComments || [];
              const localOnly = prev.filter((c) => c.fromServer === false && !incomingIds.has(String(c.id)));
              return { ...d, taskComments: [...incoming, ...localOnly] };
            });
          }
        } catch (_) {}
      }
    };

    const fetchSupport = async () => {
      try {
        let srRes = null;
        if (hasPermission('tasks.edit')) {
          srRes = await adminApi.supportRequests(200);
        } else if (role === 'supervisor' || hasPermission('support.viewEmployeeRequests')) {
          srRes = await supervisorApi.supportRequests(200);
        } else {
          srRes = await employeeApi.supportRequests(200);
        }
        const raw = srRes?.data ?? (Array.isArray(srRes) ? srRes : []);
        const list = Array.isArray(raw) ? raw : [];
        setData((d) => ({ ...d, supportRequests: list.map(mapApiSupportRequest) }));
      } catch (_) {}
    };

    const fetchProductBookings = async () => {
      if (!hasPermission('resources.viewTable')) return;
      try {
        const pbRes = await adminApi.productBookings({ perPage: 200 });
        const pbRaw = pbRes?.data ?? (Array.isArray(pbRes) ? pbRes : []);
        const pbList = Array.isArray(pbRaw) ? pbRaw : [];
        const taskBookings = pbList.filter((pb) => pb.task_id != null).map(mapApiProductBooking);
        setData((d) => ({ ...d, productSelections: taskBookings }));
      } catch (_) {}
    };

    await Promise.allSettled([
      fetchBookings(),
      fetchDepartments(),
      fetchRolesAndEmployees(),
      fetchSupervisorDirectory(),
      fetchProducts(),
      fetchTasksAndComments(),
      fetchSupport(),
      fetchProductBookings(),
    ]);
  }, [role, hasPermission]);

  /** تحديث قائمة الموظفين فقط — أسرع من refreshFromAPI الكامل. */
  const refreshEmployeesFromAPI = useCallback(async () => {
    const tokenData = getToken();
    if (!tokenData?.token) return;
    if (typeof window !== 'undefined' && window.location.pathname.includes('/admin/login')) return;

    const canFetchEmployeesFromAdmin =
      role === 'super_admin' ||
      hasPermission('users.view') ||
      needsDepartmentSupervisorList(hasPermission);

    let rolesForEmployees = [];
    try {
      const rolesRes = await adminApi.roles();
      const rList = rolesRes?.data ?? (Array.isArray(rolesRes) ? rolesRes : []);
      if (Array.isArray(rList) && rList.length > 0) {
        rolesForEmployees = rList;
        setData((d) => ({ ...d, roles: rList }));
      }
    } catch (_) {}

    if (canFetchEmployeesFromAdmin) {
      try {
        const empsRes = await adminApi.employees({ all: true });
        const eList = empsRes?.data || (Array.isArray(empsRes) ? empsRes : []);
        if (Array.isArray(eList)) {
          setData((d) => ({
            ...d,
            users: eList.map((emp) =>
              mapApiEmployee(emp, rolesForEmployees.length ? rolesForEmployees : d.roles || [])
            ),
          }));
        }
      } catch (_) {}
      return;
    }

    if (role === 'supervisor') {
      try {
        const empsRes = await supervisorApi.directoryEmployees();
        const list = empsRes?.data || empsRes;
        if (Array.isArray(list)) {
          setData((d) => ({
            ...d,
            users: list.map((emp) => mapApiEmployee(emp, d.roles || [])),
          }));
        }
      } catch (_) {}
    }
  }, [role, hasPermission]);

  /** تحديث قائمة خدمات نموذج الحجز (تشمل المخفية) — للوحة الإدارة. */
  const refreshBookingServicesFromAPI = useCallback(async () => {
    const tokenData = getToken();
    if (!tokenData?.token) return;
    if (typeof window !== 'undefined' && window.location.pathname.includes('/admin/login')) return;
    if (!hasPermission('booking_services.view')) return;
    try {
      const res = await adminApi.bookingServices();
      const list = res?.data ?? (Array.isArray(res) ? res : []);
      if (Array.isArray(list)) {
        setData((d) => ({ ...d, bookingServiceOptions: list }));
      }
    } catch (_) {}
  }, [hasPermission]);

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
  const setSupportRequests = (fn) => setData((d) => ({ ...d, supportRequests: fn(d.supportRequests || defaultSupportRequests) }));
  const setProjectActivityLogById = (fn) =>
    setData((d) => ({
      ...d,
      projectActivityLogById: fn(d.projectActivityLogById || defaultProjectActivityLogById),
    }));
  const setBookingServiceOptions = (fn) =>
    setData((d) => ({
      ...d,
      bookingServiceOptions: fn(d.bookingServiceOptions || defaultBookingServiceOptions),
    }));

  const refreshSeoFromAPI = useCallback(async () => {
    try {
      const seoRes = await publicApi.seoAll();
      if (seoRes?.data && typeof seoRes.data === 'object') {
        setSeoByPage(seoRes.data);
      }
    } catch (_) {}
    setSeoReady(true);
  }, []);

  const refreshHomeFromAPI = useCallback(async () => {
    try {
      const homeRes = await publicApi.home();
      if (homeRes?.hero) {
        const hero = mapApiHomeHero(homeRes.hero);
        setHomeHero(hero);
        saveCachedHomeHero(hero);
      }
    } catch (_) {}
    setHomeReady(true);
  }, []);

  const applyHomeHero = useCallback((hero) => {
    if (hero && typeof hero === 'object') {
      const mapped = mapApiHomeHero(hero);
      setHomeHero(mapped);
      saveCachedHomeHero(mapped);
      setHomeReady(true);
    }
  }, []);

  const refreshAboutFromAPI = useCallback(async () => {
    try {
      const aboutRes = await publicApi.about();
      if (aboutRes && typeof aboutRes === 'object') {
        setAboutContent(mapApiAbout(aboutRes));
      }
    } catch (_) {}
    setAboutReady(true);
  }, []);

  const applyAboutContent = useCallback((content) => {
    if (content && typeof content === 'object') {
      setAboutContent(mapApiAbout(content));
      setAboutReady(true);
    }
  }, []);

  const refreshServicesSectionFromAPI = useCallback(async () => {
    try {
      const servicesRes = await publicApi.services();
      if (servicesRes?.section) {
        setServicesSection(mapApiServicesSection(servicesRes.section));
      }
    } catch (_) {}
    setServicesSectionReady(true);
  }, []);

  const applyServicesSection = useCallback((section) => {
    if (section && typeof section === 'object') {
      setServicesSection(mapApiServicesSection(section));
      setServicesSectionReady(true);
    }
  }, []);

  const refreshWhyUsFromAPI = useCallback(async () => {
    try {
      const whyUsRes = await publicApi.whyUs();
      if (whyUsRes && typeof whyUsRes === 'object') {
        setWhyUsContent(mapApiWhyUs(whyUsRes));
      }
    } catch (_) {}
    setWhyUsReady(true);
  }, []);

  const applyWhyUsContent = useCallback((content) => {
    if (content && typeof content === 'object') {
      setWhyUsContent(mapApiWhyUs(content));
      setWhyUsReady(true);
    }
  }, []);

  const refreshBlogSectionFromAPI = useCallback(async () => {
    try {
      const blogSecRes = await publicApi.blogSection();
      if (blogSecRes && typeof blogSecRes === 'object') {
        setBlogSection(mapApiBlogSection(blogSecRes));
      }
    } catch (_) {}
    setBlogSectionReady(true);
  }, []);

  const applyBlogSection = useCallback((section) => {
    if (section && typeof section === 'object') {
      setBlogSection(mapApiBlogSection(section));
      setBlogSectionReady(true);
    }
  }, []);

  const refreshContactFromAPI = useCallback(async () => {
    try {
      const contactRes = await publicApi.contactSection();
      if (contactRes && typeof contactRes === 'object') {
        setContactContent(mapApiContact(contactRes));
      }
    } catch (_) {}
    setContactReady(true);
  }, []);

  const applyContactContent = useCallback((content) => {
    if (content && typeof content === 'object') {
      setContactContent(mapApiContact(content));
      setContactReady(true);
    }
  }, []);

  const refreshSocialMediaFromAPI = useCallback(async () => {
    try {
      const socialRes = await publicApi.socialMedia();
      if (socialRes && typeof socialRes === 'object') {
        const social = mapApiSocialMedia(socialRes);
        setSocialMediaContent(social);
        saveCachedSocialMedia(social);
      }
    } catch (_) {}
    setSocialMediaReady(true);
  }, []);

  const applySocialMediaContent = useCallback((content) => {
    if (content && typeof content === 'object') {
      const mapped = mapApiSocialMedia(content);
      setSocialMediaContent(mapped);
      saveCachedSocialMedia(mapped);
      setSocialMediaReady(true);
    }
  }, []);

  return (
    <AppDataContext.Provider value={{ ...data, seoByPage, seoReady, homeHero, homeReady, aboutContent, aboutReady, servicesSection, servicesSectionReady, whyUsContent, whyUsReady, blogSection, blogSectionReady, contactContent, contactReady, socialMediaContent, socialMediaReady, refreshSeoFromAPI, refreshHomeFromAPI, refreshAboutFromAPI, refreshServicesSectionFromAPI, refreshWhyUsFromAPI, refreshBlogSectionFromAPI, refreshContactFromAPI, refreshSocialMediaFromAPI, applyHomeHero, applyAboutContent, applyServicesSection, applyWhyUsContent, applyBlogSection, applyContactContent, applySocialMediaContent, setServices, setArticles, setBookings, setGalleryImages, setVirtualEventsItems, setResources, setResourceBookings, setResourceRequests, setDepartments, setUsers, setRoles, setTasks, setProductSelections, setTaskComments, setSupportRequests, setProjectActivityLogById, setBookingServiceOptions, refreshBookingsFromAPI, refreshEmployeesFromAPI, refreshBookingServicesFromAPI, refreshFromAPI }}>
      {children}
    </AppDataContext.Provider>
  );
}

export function useAppData() {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error('useAppData must be used within AppDataProvider');
  return ctx;
}
