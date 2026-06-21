function trimSlash(s) {
  return String(s || '').trim().replace(/\/+$/, '');
}

/** إنتاج: رابط مطلق للـ API (مثال: https://back.example.com/api). التطوير المحلي: اتركه فارغًا ليُستخدم /api مع proxy في Vite */
const envApi = trimSlash(import.meta.env.VITE_API_BASE_URL);
export const API_BASE = envApi || '/api';

const envStorage = trimSlash(import.meta.env.VITE_STORAGE_BASE_URL);
function storageBaseDefault() {
  if (!envApi || envApi === '/api') return '/storage';
  const withoutApi = envApi.replace(/\/api$/, '');
  return `${withoutApi}/storage`;
}
export const STORAGE_BASE = envStorage || storageBaseDefault();

/** مسارات ملفات التخزين للعرض (صور منتجات، مرفقات) عندما يكون الـ API على دومين آخر */
export function storagePublicUrl(path) {
  if (path == null || typeof path !== 'string') return path || '';
  const p = path.replace(/\\/g, '/').trim();
  if (!p || p.startsWith('data:') || /^https?:\/\//i.test(p)) return p;
  const base = STORAGE_BASE.replace(/\/+$/, '');
  if (p.startsWith('/storage/')) {
    if (base === '/storage') return p;
    return `${base}${p.slice('/storage'.length)}`;
  }
  let key = p.replace(/^\/+/, '');
  if (key.startsWith('storage/')) {
    key = key.slice('storage/'.length);
  }
  return `${base}/${key}`;
}

const BASE = API_BASE;

const TOKEN_KEY = 'ghuraab_token';

/** رسالة موحّدة عند محاولة استدعاء API محمي بدون JWT (تظهر في alert / معالجات الأخطاء) */
export const NO_API_TOKEN_MESSAGE =
  'لا يوجد توكن تسجيل دخول للسيرفر (JWT). الحل: شغّل الباكند، ثم من «تسجيل الخروج» ثم «تسجيل الدخول» بنفس الحساب مع اتصال الـ API ناجح. وضع التطوير المحلي بدون سيرفر يبقيك داخل اللوحة لكن دون حفظ على الخادم.';

/**
 * يقرأ التوكن من التخزين ويتحقق أنه نص غير فارغ.
 * يدعم الشكل JSON { token, guard } أو (للتوافق) نص JWT مباشرة.
 */
export function getToken() {
  try {
    const raw = localStorage.getItem(TOKEN_KEY);
    if (!raw) return null;
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const normalizeGuard = (g) => {
      const gg = typeof g === 'string' ? g.trim() : '';
      // JWT الموحّد الخاص باللوحة يُستخدم دائماً مع guard=employess.
      // أي قيم قديمة/غير متوافقة (مثل supervisor/admin_api) نطبعها إلى employess لتفادي 401.
      return gg ? 'employess' : 'employess';
    };
    if (trimmed.startsWith('{')) {
      const data = JSON.parse(trimmed);
      const token = typeof data?.token === 'string' ? data.token.trim() : '';
      if (!token) return null;
      return {
        token,
        guard: normalizeGuard(data?.guard),
      };
    }
    return { token: trimmed, guard: 'employess' };
  } catch {
    return null;
  }
}

export function saveToken(token, guard) {
  const t = typeof token === 'string' ? token.trim() : '';
  if (!t) return;
  const g = typeof guard === 'string' && guard.trim() ? guard.trim() : 'employess';
  localStorage.setItem(TOKEN_KEY, JSON.stringify({ token: t, guard: g }));
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}

function getAuth() {
  const t = getToken();
  if (!t?.token) return {};
  return {
    Authorization: `Bearer ${t.token}`,
    // للـ API المحمي بـ JWT (auth:employess) نرسل دائماً employess لتفادي اختلافات قديمة.
    'X-Guard': 'employess',
  };
}

/** مسارات API المحمية بتوكن employess (JWT الموحّد) */
function pathRequiresToken(path) {
  return (
    path.startsWith('/admin') ||
    path.startsWith('/super-admin') ||
    path.startsWith('/supervisor') ||
    path.startsWith('/employee')
  );
}

async function request(method, path, body, fetchOpts = {}) {
  const auth = getAuth();
  const { signal, ...restFetch } = fetchOpts;

  // إذا كان المسار يتطلب توكن ولا يوجد توكن → لا ترسل الطلب
  if (pathRequiresToken(path) && !auth.Authorization) {
    throw { status: 401, data: { message: NO_API_TOKEN_MESSAGE } };
  }

  const headers = { 'Content-Type': 'application/json', Accept: 'application/json', ...auth };
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal,
    ...restFetch,
  });

  // إذا انتهت صلاحية التوكن (401 فقط) → امسح وأعد للدخول
  // 403 = مسموح بالدخول لكن بدون صلاحية كافية (مشرف/موظف) → لا تمسح التوكن
  if (res.status === 401 && pathRequiresToken(path)) {
    clearToken();
    localStorage.removeItem('ghuraab_admin');
    if (typeof window !== 'undefined' && !window.location.pathname.includes('/admin/login')) {
      window.location.href = '/admin/login';
    }
    throw { status: 401, data: {} };
  }

  const json = await res.json().catch(() => ({}));
  // 403 = مسموح بالدخول لكن بدون صلاحية كافية (مثلاً مشرف لا يملك إذن عرض موظفين أو أدوار)
  // لكي لا يظهر خطأ مزعج في الكونسول لكل دور لا يملك صلاحية، نعالج 403 في طلبات GET
  // بإرجاع نتيجة فارغة بدلاً من رمي استثناء، مع الإبقاء على السلوك الافتراضي لبقية الحالات.
  if (!res.ok) {
    if (!json || (typeof json === 'object' && Object.keys(json).length === 0)) {
      throw { status: res.status, data: { message: `فشل الطلب (HTTP ${res.status})` } };
    }
    if (res.status === 403 && method === 'GET') {
      // توحيد الشكل: إن وُجدت data نرجعها كما هي، وإلا نرجع كائن فيه data:[]
      if (json && (Array.isArray(json) || json.data !== undefined)) {
        return json;
      }
      return { data: [] };
    }
    throw { status: res.status, data: json };
  }
  return json;
}

async function requestForm(method, path, formData) {
  const auth = getAuth();

  if (pathRequiresToken(path) && !auth.Authorization) {
    throw { status: 401, data: { message: NO_API_TOKEN_MESSAGE } };
  }

  const headers = { Accept: 'application/json', ...auth };
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: formData,
  });

  if (res.status === 401 && pathRequiresToken(path)) {
    clearToken();
    localStorage.removeItem('ghuraab_admin');
    if (typeof window !== 'undefined' && !window.location.pathname.includes('/admin/login')) {
      window.location.href = '/admin/login';
    }
    throw { status: 401, data: {} };
  }

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (!json || (typeof json === 'object' && Object.keys(json).length === 0)) {
      throw { status: res.status, data: { message: `فشل الطلب (HTTP ${res.status})` } };
    }
    throw { status: res.status, data: json };
  }
  return json;
}

const get  = (path, fetchOpts)        => request('GET',    path, undefined, fetchOpts);
const post = (path, body, fetchOpts)  => request('POST',   path, body, fetchOpts);

/** استخراج قائمة دعوات الحشد من JSON (مصفوفة عارية أو paginator لـ Laravel { data: [...] }). */
export function normalizeCrowdListResponse(res) {
  if (res == null) return [];
  if (Array.isArray(res)) return res;
  if (Array.isArray(res.data)) return res.data;
  return [];
}
const put  = (path, body, fetchOpts)  => request('PUT',    path, body, fetchOpts);

/** استخراج رسالة خطأ من استجابة الـ API (422 وغيرها) */
export function extractApiErrorMessage(err, fallback = '') {
  const data = err?.data;
  if (!data) return fallback;
  if (typeof data.message === 'string' && data.message.trim()) return data.message;
  if (data.errors && typeof data.errors === 'object') {
    const first = Object.values(data.errors).flat().find((m) => typeof m === 'string' && m.trim());
    if (first) return first;
  }
  return fallback;
}
const patch = (path, body, fetchOpts) => request('PATCH',  path, body, fetchOpts);
const del  = (path, fetchOpts)        => request('DELETE', path, undefined, fetchOpts);
const postForm = (path, formData) => requestForm('POST', path, formData);
const putForm  = (path, formData) => requestForm('PUT',  path, formData);

// ─── Auth ────────────────────────────────────────────────
export const authApi = {
  login:  (email, password) => post('/auth/unified-login', { email, password }),
  logout: ()                => post('/auth/unified-logout'),
  passwordSendCode: (email) => post('/auth/password/send-code', { email }),
  passwordVerifyCode: (email, code) => post('/auth/password/verify-code', { email, code }),
  passwordReset: (email, reset_token, new_password) =>
    post('/auth/password/reset', { email, reset_token, new_password }),
};

// ─── Public ──────────────────────────────────────────────
export const publicApi = {
  home:     ()     => get('/home'),
  services: ()     => get('/services'),
  bookingServices: () => get('/booking-services'),
  galleryImages: () => get('/gallery-images'),
  serviceEventImages: () => get('/service-event-images'),
  blog: async (pageOrOpts) => {
    if (pageOrOpts && typeof pageOrOpts === 'object' && pageOrOpts.all) {
      const perPage = pageOrOpts.perPage ?? 50;
      const acc = [];
      let page = 1;
      let lastPage = 1;
      do {
        const res = await get(`/blog?per_page=${perPage}&page=${page}`);
        const list = res?.data;
        lastPage = Number(res?.last_page) || 1;
        if (Array.isArray(list)) acc.push(...list);
        page += 1;
      } while (page <= lastPage);
      return { data: acc, last_page: 1, total: acc.length };
    }
    const p = typeof pageOrOpts === 'number' ? pageOrOpts : 1;
    return get(`/blog?per_page=50&page=${p}`);
  },
  blogPost: (id)   => get(`/blog/${id}`),
  events:   ()     => get('/events'),
  about:    ()     => get('/about'),
  whyUs:    ()     => get('/why-us'),
  blogSection: () => get('/blog-section'),
  contactSection: () => get('/contact-section'),
  socialMedia: () => get('/social-media'),
  seoAll:   ()     => get('/seo'),
  seoPage:  (key)  => get(`/seo/${encodeURIComponent(key)}`),
  contact:  (data) => post('/contact', data),
  booking:  (data, fetchOpts) => post('/bookings', data, fetchOpts),
};

// ─── Admin ───────────────────────────────────────────────
export const adminApi = {
  // جلسة المستخدم + صلاحيات فعلية من السيرفر (تطابق hasPermission في الباكند)
  me: () => get('/admin/me'),

  // Stats
  stats: () => get('/admin/stats'),

  /** إشعارات النظام (المدير/السوبر أدمن: كل السجل؛ غيرهم: إشعاراتهم فقط) */
  notifications: (page = 1, perPage = 30) =>
    get(`/admin/notifications?per_page=${perPage}&page=${page}`),
  /** نفس القائمة بما فيها المقروءة (مسار صريح) */
  notificationsAll: (page = 1, perPage = 30) =>
    get(`/admin/notifications/all?per_page=${perPage}&page=${page}`),
  notificationsUnreadCount: () => get('/admin/notifications/unread-count'),
  markNotificationRead: (activityId) => patch(`/admin/notifications/${activityId}/read`, {}),
  hideNotification: (activityId) => post(`/admin/notifications/${activityId}/hide`, {}),
  /** تقرير إداري: صفوف تفاعل المستخدمين مع الإشعارات */
  notificationsReport: (page = 1, perPage = 50) =>
    get(`/admin/notifications/report?per_page=${perPage}&page=${page}`),

  // Bookings
  bookings:       (opts) => {
    const o = typeof opts === 'number' ? { page: opts } : (opts || {});
    const page = o.page ?? 1;
    const perPage = o.perPage ?? 200;
    const p = new URLSearchParams();
    p.set('per_page', String(perPage));
    p.set('page', String(page));
    if (o.onlyTrashed) p.set('only_trashed', '1');
    if (o.forRegistry) p.set('for_registry', '1');
    if (o.summary) p.set('summary', '1');
    return get(`/admin/bookings?${p.toString()}`);
  },
  createBooking:  (data)     => post('/admin/bookings', data),
  updateBooking:  (id, data) => put(`/admin/bookings/${id}`, data),
  /** تم الانتهاء — إرسال للمراجعة (مدير/سوبر أدمن) */
  submitBookingForReview: (id) => put(`/admin/bookings/${id}/submit-for-review`, {}),
  /** اعتماد إتمام الموظف — مكتمل (صلاحية bookings.reviewCompletion) */
  reviewBookingCompletion: (id) => put(`/admin/bookings/${id}/review-completion`, {}),
  deleteBooking:  (id)       => del(`/admin/bookings/${id}`),
  /** سجل حجوزات الموارد مجمّع حسب الموظف (صلاحية bookings.registry). opts: { booking_id?, internal_only? } */
  bookingRegistry: (registryStatus = 'all', opts = {}) => {
    const p = new URLSearchParams();
    p.set('registry_status', String(registryStatus || 'all'));
    if (opts && typeof opts === 'object') {
      if (opts.booking_id != null && opts.booking_id !== '') {
        p.set('booking_id', String(opts.booking_id));
      }
      if (opts.internal_only) {
        p.set('internal_only', '1');
      }
    }
    const q = p.toString();
    return get(`/admin/booking-registry?${q}`);
  },
  /** توفر الموظف حسب date_ranges (تعارض مع حجوزات محجوزة على التقويم) */
  checkEmployeeAvailability: (data) => post('/admin/employee-availability', data),

  // Events
  events:         (page)     => get(`/admin/events?per_page=20&page=${page || 1}`),
  createEvent:    (data)     => post('/admin/events', data),
  updateEvent:    (id, data) => put(`/admin/events/${id}`, data),
  deleteEvent:    (id)       => del(`/admin/events/${id}`),

  // Blog
  createBlog:     (data)     => post('/admin/blog', data),
  updateBlog:     (id, data) => put(`/admin/blog/${id}`, data),
  deleteBlog:     (id)       => del(`/admin/blog/${id}`),

  // SEO (tab + embedded in blog/services)
  seoPages:       ()         => get('/admin/seo'),
  seoPage:        (key)      => get(`/admin/seo/${encodeURIComponent(key)}`),
  updateSeo: (key, data) => {
    if (typeof FormData !== 'undefined' && data instanceof FormData) {
      data.append('_method', 'PUT');
      return postForm(`/admin/seo/${encodeURIComponent(key)}`, data);
    }
    return put(`/admin/seo/${encodeURIComponent(key)}`, data);
  },

  homeContent: () => get('/admin/home-content'),
  updateHomeContent: (data) => {
    if (typeof FormData !== 'undefined' && data instanceof FormData) {
      data.append('_method', 'PUT');
      return postForm('/admin/home-content', data);
    }
    return put('/admin/home-content', data);
  },

  aboutContent: () => get('/admin/about-content'),
  updateAboutContent: (data) => put('/admin/about-content', data),

  servicesSection: () => get('/admin/services-section'),
  updateServicesSection: (data) => put('/admin/services-section', data),

  whyUsContent: () => get('/admin/why-us-content'),
  updateWhyUsContent: (data) => {
    if (typeof FormData !== 'undefined' && data instanceof FormData) {
      data.append('_method', 'PUT');
      return postForm('/admin/why-us-content', data);
    }
    return put('/admin/why-us-content', data);
  },

  contactContent: () => get('/admin/contact-content'),
  updateContactContent: (data) => put('/admin/contact-content', data),

  socialMediaContent: () => get('/admin/social-media-content'),
  updateSocialMediaContent: (data) => {
    if (typeof FormData !== 'undefined' && data instanceof FormData) {
      data.append('_method', 'PUT');
      return postForm('/admin/social-media-content', data);
    }
    return put('/admin/social-media-content', data);
  },

  blogSection: () => get('/admin/blog-section'),
  updateBlogSection: (data) => put('/admin/blog-section', data),

  // Services
  createService:  (data)     => post('/admin/services', data),
  updateService:  (id, data) => put(`/admin/services/${id}`, data),
  deleteService:  (id)       => del(`/admin/services/${id}`),

  // Booking form service options (independent from homepage services)
  bookingServices: () => get('/admin/booking-services'),
  createBookingService: (data) => post('/admin/booking-services', data),
  updateBookingService: (id, data) => put(`/admin/booking-services/${id}`, data),
  deleteBookingService: (id) => del(`/admin/booking-services/${id}`),

  // Services media (Gallery + Service events images)
  galleryImages: () => get('/admin/gallery-images'),
  createGalleryImage: (imageDataOrFile, title) => {
    if (typeof imageDataOrFile === 'string') {
      return post('/admin/gallery-images', { image_data: imageDataOrFile, title: title || '' });
    }
    const fd = new FormData();
    fd.append('image', imageDataOrFile);
    if (title) fd.append('title', title);
    return postForm('/admin/gallery-images', fd);
  },
  updateGalleryImage: (id, imageDataOrFile, title, order) => {
    if (typeof imageDataOrFile === 'string') {
      return post(`/admin/gallery-images/${id}`, { image_data: imageDataOrFile, title: title ?? '', order });
    }
    const fd = new FormData();
    if (imageDataOrFile) fd.append('image', imageDataOrFile);
    if (title !== undefined) fd.append('title', title ?? '');
    if (order !== undefined && order !== null) fd.append('order', String(order));
    return postForm(`/admin/gallery-images/${id}`, fd);
  },
  deleteGalleryImage: (id) => del(`/admin/gallery-images/${id}`),

  serviceEventImages: (serviceId) => get(`/admin/service-event-images${serviceId ? `?service_id=${serviceId}` : ''}`),
  createServiceEventImage: (serviceId, imageDataOrFile, title) => {
    if (typeof imageDataOrFile === 'string') {
      return post('/admin/service-event-images', { service_id: serviceId, image_data: imageDataOrFile, title: title || '' });
    }
    const fd = new FormData();
    fd.append('service_id', String(serviceId));
    fd.append('image', imageDataOrFile);
    if (title) fd.append('title', title);
    return postForm('/admin/service-event-images', fd);
  },
  updateServiceEventImage: (id, imageDataOrFile, title, order) => {
    if (typeof imageDataOrFile === 'string') {
      return post(`/admin/service-event-images/${id}`, { image_data: imageDataOrFile, title: title ?? '', order });
    }
    const fd = new FormData();
    if (imageDataOrFile) fd.append('image', imageDataOrFile);
    if (title !== undefined) fd.append('title', title ?? '');
    if (order !== undefined && order !== null) fd.append('order', String(order));
    return postForm(`/admin/service-event-images/${id}`, fd);
  },
  deleteServiceEventImage: (id) => del(`/admin/service-event-images/${id}`),

  // Departments
  departments:        ()         => get('/admin/departments'),
  createDepartment:   (data)     => post('/admin/departments', data),
  updateDepartment:   (id, data) => put(`/admin/departments/${id}`, data),
  deleteDepartment:   (id)       => del(`/admin/departments/${id}`),

  // Employees — مرّر { all: true } لجلب كل الصفحات (مزامنة التحقق من البريد مع السيرفر)
  employees:       async (pageOrOpts) => {
    if (pageOrOpts && typeof pageOrOpts === 'object' && pageOrOpts.all) {
      const perPage = pageOrOpts.perPage ?? 100;
      const acc = [];
      let page = 1;
      let lastPage = 1;
      do {
        const res = await get(`/admin/employees?per_page=${perPage}&page=${page}`);
        const list = res?.data;
        lastPage = Number(res?.last_page) || 1;
        if (Array.isArray(list)) acc.push(...list);
        page += 1;
      } while (page <= lastPage);
      return { data: acc, last_page: 1, current_page: 1, total: acc.length };
    }
    const p = typeof pageOrOpts === 'number' ? pageOrOpts : 1;
    return get(`/admin/employees?per_page=50&page=${p}`);
  },
  createEmployee:  (data)     => post('/admin/employees', data),
  updateEmployee:  (id, data) => put(`/admin/employees/${id}`, data),
  deleteEmployee:  (id)       => del(`/admin/employees/${id}`),

  // Products
  products:        ()         => get('/admin/products'),
  createProduct:   (data)     => post('/admin/products', data),
  updateProduct:   (id, data) => put(`/admin/products/${id}`, data),
  deleteProduct:   (id)       => del(`/admin/products/${id}`),

  // Projects / Tasks / Comments
  projects:        ()         => get('/admin/projects'),
  createProject:   (data)     => post('/admin/projects', data),
  updateProject:   (id, data) => put(`/admin/projects/${id}`, data),
  deleteProject:   (id)       => del(`/admin/projects/${id}`),

  tasks:           (perPage)  => get(`/admin/tasks?per_page=${perPage || 100}&page=1`),
  createTask:      (data)     => post('/admin/tasks', data),
  updateTask:      (id, data) => put(`/admin/tasks/${id}`, data),
  deleteTask:      (id)       => del(`/admin/tasks/${id}`),

  comments:        (perPage)  => get(`/admin/comments?per_page=${perPage || 100}&page=1`),
  createComment:   (data)     => post('/admin/comments', data),
  /** task_id + اختياري body + ملفات — يمر عبر comment.store (tasks.add أو attachments.upload) */
  createCommentWithFiles: ({ task_id, body, files }) => {
    const fd = new FormData();
    fd.append('task_id', String(task_id));
    if (body) fd.append('body', body);
    (files || []).forEach((f) => fd.append('attachments[]', f));
    return postForm('/admin/comments', fd);
  },
  deleteComment:   (id)       => del(`/admin/comments/${id}`),
  /** استبدال مرفق واحد (صلاحية attachments.edit) — مثلاً بعد تعديل الصورة خارج النظام */
  replaceCommentAttachment: (commentId, index, file) => {
    const fd = new FormData();
    fd.append('file', file);
    return postForm(`/admin/comments/${commentId}/attachments/${index}`, fd);
  },

  // طلبات الدعم (أدمن)
  supportRequests: (perPage) => get(`/admin/support-requests?per_page=${perPage || 200}&page=1`),
  updateSupportRequest: (id, data) => put(`/admin/support-requests/${id}`, data),

  // حجوزات المنتجات (للمهام/الفعاليات)
  productBookings: (params = {}) => {
    const p = new URLSearchParams();
    if (params.perPage) p.set('per_page', params.perPage);
    if (params.taskId != null) p.set('task_id', params.taskId);
    const q = p.toString();
    return get(`/admin/product-bookings${q ? `?${q}` : ''}`);
  },
  // حجز منتج لمهمة
  bookTaskProduct: (taskId, data) => post(`/admin/tasks/${taskId}/product-bookings`, data),
  // إلغاء/حذف حجز منتج
  deleteProductBooking: (id) => del(`/admin/product-bookings/${id}`),
  // إنشاء طلب دعم من الأدمن (نيابة عن موظف)
  createSupportRequest: (data) => post('/admin/support-requests', data),

  // الأدوار (مدير عام فقط — Super Admin)
  roles:           ()         => get('/super-admin/roles'),
  createRole:      (data)     => post('/super-admin/roles', data),
  updateRole:      (id, data) => put(`/super-admin/roles/${id}`, data),
  deleteRole:      (id)       => del(`/super-admin/roles/${id}`),
  // تحديث دور مستخدم (نرسل role_id العددي)
  updateUserRole:  (id, roleId) => put(`/super-admin/users/${id}/role`, { role: Number(roleId) }),

  // ─── Crowds / Invitations (حشود) ─────────────────────────
  crowdsTemplate: () => get('/admin/crowds/template'),
  crowdsList: (bookingId, page = 1, perPage = 200) =>
    get(`/admin/bookings/${bookingId}/crowds?per_page=${perPage}&page=${page}`),
  crowdsExport: (bookingId) => get(`/admin/bookings/${bookingId}/crowds/export`),
  createCrowds: (bookingId, people, opts = {}) =>
    post(`/admin/bookings/${bookingId}/crowds`, {
      people,
      send_email: Boolean(opts.send_email),
      send_sms: Boolean(opts.send_sms),
      email_send_at: opts.email_send_at || null,
      invitation_message: opts.invitation_message || null,
      qr_starts_at: opts.qr_starts_at || null,
    }),
  importCrowds: (bookingId, file, opts = {}) => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('send_email', Boolean(opts.send_email) ? '1' : '0');
    fd.append('send_sms', Boolean(opts.send_sms) ? '1' : '0');
    if (opts.email_send_at) fd.append('email_send_at', String(opts.email_send_at));
    if (opts.invitation_message) fd.append('invitation_message', String(opts.invitation_message));
    if (opts.qr_starts_at) fd.append('qr_starts_at', String(opts.qr_starts_at));
    return postForm(`/admin/bookings/${bookingId}/crowds/import`, fd);
  },
  parseCrowdsExcel: (bookingId, file) => {
    const fd = new FormData();
    fd.append('file', file);
    return postForm(`/admin/bookings/${bookingId}/crowds/parse`, fd);
  },

  // Logos for invitation HTML
  crowdsLogos: (bookingId) => get(`/admin/bookings/${bookingId}/crowds/logos`),
  uploadCrowdsLogo: (bookingId, file, meta = {}) => {
    const fd = new FormData();
    fd.append('image', file);
    if (meta.title) fd.append('title', meta.title);
    if (meta.order != null) fd.append('order', String(meta.order));
    return postForm(`/admin/bookings/${bookingId}/crowds/logos`, fd);
  },
  deleteCrowdsLogo: (bookingId, logoId) => del(`/admin/bookings/${bookingId}/crowds/logos/${logoId}`),

  crowdsPhotos: (bookingId) => get(`/admin/bookings/${bookingId}/crowds/photos`),
  uploadCrowdsPhoto: (bookingId, file, meta = {}) => {
    const fd = new FormData();
    fd.append('image', file);
    if (meta.title) fd.append('title', meta.title);
    if (meta.order != null) fd.append('order', String(meta.order));
    return postForm(`/admin/bookings/${bookingId}/crowds/photos`, fd);
  },
  deleteCrowdsPhoto: (bookingId, photoId) => del(`/admin/bookings/${bookingId}/crowds/photos/${photoId}`),

  crowdsSettings: (bookingId) => get(`/admin/bookings/${bookingId}/crowds/settings`),
  updateCrowdsSettings: (bookingId, data) => patch(`/admin/bookings/${bookingId}/crowds/settings`, data || {}),

  crowdsReminders: (bookingId) => get(`/admin/bookings/${bookingId}/crowds/reminders`),
  createCrowdsReminder: (bookingId, data) => post(`/admin/bookings/${bookingId}/crowds/reminders`, data || {}),
  crowdsReminderTargets: (bookingId, reminderId) => get(`/admin/bookings/${bookingId}/crowds/reminders/${reminderId}/targets`),
  deleteCrowdsReminder: (bookingId, reminderId) => del(`/admin/bookings/${bookingId}/crowds/reminders/${reminderId}`),

  // Attendance
  attendanceAttempts: (bookingId, perPage = 200) => {
    const p = new URLSearchParams();
    if (bookingId != null && bookingId !== '') p.set('booking_id', String(bookingId));
    p.set('per_page', String(perPage));
    return get(`/admin/attendance/attempts?${p.toString()}`);
  },
  // backend route is POST /api/invitations/scan (not /api/admin/...)
  // booking_id is optional; when provided server will reject QR from other bookings.
  scanInvitationAdmin: (token, bookingId) =>
    post('/invitations/scan', { token, via: 'qr', booking_id: bookingId != null && bookingId !== '' ? Number(bookingId) : null }),

  // RSVP (public)
  rsvpInfo: (token) => get(`/invitations/rsvp?token=${encodeURIComponent(String(token || ''))}`),
  rsvpRespond: (token, status) => post('/invitations/rsvp', { token, status }),

  // Surveys (public)
  surveyInfo: (token) => get(`/surveys/info?token=${encodeURIComponent(String(token || ''))}`),
  surveySubmit: (token, answers) => post('/surveys/submit', { token, answers }),

  // Surveys (admin)
  crowdsSurveys: () => get('/admin/crowds/surveys'),
  createCrowdsSurvey: (bookingId, data) => post(`/admin/bookings/${bookingId}/crowds/surveys`, data || {}),
  deleteCrowdsSurvey: (surveyId) => del(`/admin/crowds/surveys/${surveyId}`),

  crowdsSurveyDispatches: (bookingId) => get(`/admin/bookings/${bookingId}/crowds/survey-dispatches`),
  createCrowdsSurveyDispatch: (bookingId, data) => post(`/admin/bookings/${bookingId}/crowds/survey-dispatches`, data || {}),
  crowdsSurveyDispatchTargets: (bookingId, dispatchId) => get(`/admin/bookings/${bookingId}/crowds/survey-dispatches/${dispatchId}/targets`),
  deleteCrowdsSurveyDispatch: (bookingId, dispatchId) => del(`/admin/bookings/${bookingId}/crowds/survey-dispatches/${dispatchId}`),

  // Google Calendar — مزامنة المشاريع (يتطلب تفعيل الباكند)
  googleCalendarStatus:    () => get('/admin/google-calendar/status'),
  googleCalendarConnect: () => get('/admin/google-calendar/connect'),
  googleCalendarDisconnect: () => del('/admin/google-calendar/disconnect'),
  googleCalendarSync:    () => post('/admin/google-calendar/sync', {}),
};

// ─── Super Admin: طابور التصعيد (employess + isSuperAdmin على المسارات) ───
export const superAdminApi = {
  supportRequests: (perPage) => get(`/super-admin/support-requests?per_page=${perPage || 200}&page=1`),
  updateSupportRequest: (id, data) => put(`/super-admin/support-requests/${id}`, data),
};

// ─── Employee (employess guard) ──────────────────────────
export const employeeApi = {
  updateProfile: (data) => put('/employee/profile', data),
  changePassword: (old_password, new_password) =>
    post('/employee/profile/change-password', {
      old_password,
      new_password,
      new_password_confirmation: new_password,
    }),
  /** مهام الموظف الحالي (للعرض مع المشاريع المرتبطة) */
  tasks: (perPage) => get(`/employee/tasks?per_page=${perPage || 200}&page=1`),
  /** تم الانتهاء — إرسال المشروع للمراجعة (صلاحية bookings.completeAssigned + تعيين على مهمة) */
  completeAssignedBooking: (bookingId) => put(`/employee/bookings/${bookingId}/complete`, {}),
  /** تعليقات كل مهام الموظف (بديل /admin/comments عند عدم وجود tasks.edit) */
  allTaskComments: () => get('/employee/task-comments'),
  supportRequests: (perPage) => get(`/employee/support-requests?per_page=${perPage || 200}&page=1`),
  createSupportRequest: (data) => post('/employee/support-requests', data),
  /** تعليق على مهمة الموظف — JSON أو FormData عند وجود مرفقات (يلزم attachments.upload) */
  addTaskComment: (taskId, body, files) => {
    if (files && files.length) {
      const fd = new FormData();
      if (body) fd.append('body', body);
      files.forEach((f) => fd.append('attachments[]', f));
      return postForm(`/employee/tasks/${taskId}/comments`, fd);
    }
    return post(`/employee/tasks/${taskId}/comments`, { body });
  },
  replaceTaskCommentAttachment: (taskId, commentId, index, file) => {
    const fd = new FormData();
    fd.append('file', file);
    return postForm(`/employee/tasks/${taskId}/comments/${commentId}/attachments/${index}`, fd);
  },
};

// ─── Supervisor ─────────────────────────────────────────
export const supervisorApi = {
  supportRequests: (perPage) => get(`/supervisor/support-requests?per_page=${perPage || 200}&page=1`),
  updateSupportRequest: (id, data) => put(`/supervisor/support-requests/${id}`, data),
  directoryDepartments: () => get('/supervisor/directory/departments'),
  directoryEmployees: (departmentId) => get(`/supervisor/directory/employees${departmentId ? `?department_id=${departmentId}` : ''}`),
};

