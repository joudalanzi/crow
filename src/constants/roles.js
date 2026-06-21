// Role hierarchy: super_admin > admin > supervisor > employee
export const ROLES = {
  SUPER_ADMIN: 'super_admin',
  ADMIN: 'admin',
  SUPERVISOR: 'supervisor',
  EMPLOYEE: 'employee',
};

export const ROLE_LABELS = {
  [ROLES.SUPER_ADMIN]: 'مدير عام',
  [ROLES.ADMIN]: 'مدير',
  [ROLES.SUPERVISOR]: 'مشرف',
  [ROLES.EMPLOYEE]: 'موظف',
  intern: 'متدرب',
};

export const TASK_STATUS = {
  PENDING: 'pending',
  IN_PROGRESS: 'in_progress',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
};

export const TASK_STATUS_LABELS = {
  [TASK_STATUS.PENDING]: 'قيد الانتظار',
  [TASK_STATUS.IN_PROGRESS]: 'قيد التنفيذ',
  [TASK_STATUS.COMPLETED]: 'مكتمل',
  [TASK_STATUS.CANCELLED]: 'ملغي',
};

// Allowed next statuses (strict pipeline)
export const TASK_STATUS_NEXT = {
  [TASK_STATUS.PENDING]: [TASK_STATUS.IN_PROGRESS, TASK_STATUS.CANCELLED],
  [TASK_STATUS.IN_PROGRESS]: [TASK_STATUS.COMPLETED, TASK_STATUS.CANCELLED],
  [TASK_STATUS.COMPLETED]: [],
  [TASK_STATUS.CANCELLED]: [],
};

export const PRODUCT_LIVE_STATUS = {
  AVAILABLE: 'available',
  BOOKED_THIS_DATE: 'booked_this_date',
  UNAVAILABLE: 'unavailable',
};

// --- قائمة الصلاحيات الكاملة ---
export const ALL_PERMISSIONS = {
  // المشاريع
  'bookings.view':         'عرض قائمة المشاريع (الكل)',
  'bookings.viewAssigned': 'عرض مشاريع الموظف فقط',
  'bookings.add':          'إضافة مشروع جديد',
  'bookings.edit':         'تعديل مشروع (التاريخ والوقت والتفاصيل)',
  // الحشود والدعوات
  'crowds.manage':         'إدارة الحشود (استيراد/إرسال/تصدير/شعارات/صور)',
  // الحضور (ماسح + لوحة)
  'attendance.scan':       'لوحة الحضور + ماسح QR (الدخول/الرفض)',
  'bookings.delete':       'حذف مشروع',
  'bookings.changeStatus': 'تغيير حالة المشروع',
  'bookings.completeAssigned': 'تم الانتهاء — إرسال المشروع للمراجعة',
  'bookings.reviewCompletion': 'اعتماد إتمام المشروع',
  'bookings.editTaskDate': 'تعديل تاريخ ووقت المهمة',
  'bookings.registry': 'سجل الحجوزات (عرض حجوزات الموارد لكل موظف)',
  // المهام
  'tasks.add':          'إضافة مهمة للمشروع',
  'tasks.edit':         'تعديل مهمة',
  'tasks.delete':       'حذف مهمة',
  'tasks.changeStatus': 'تغيير حالة المهمة',
  // المنتجات وحجز الموارد
  'resources.viewTable':       'عرض جدول المنتجات وحالتها',
  'resources.book':            'حجز منتج',
  'resources.requestMissing':  'طلب دعم — منتج غير موجود',
  'resources.requestBooked':   'طلب دعم — منتج محجوز في التاريخ',
  'resources.notes':           'كتابة ملاحظات خاصة',
  'resources.acknowledgment':  'الإقرار بالاستلام والتوقيع',
  // نظام طلبات الدعم
  'support.viewEmployeeRequests': 'استقبال طلبات الموظفين وعرضها',
  'support.escalateToAdmin':      'إرسال طلب الموظف للمدير (تصعيد)',
  'support.notifyEmployee':       'إشعار الموظف بالنتيجة — تم التوفير',
  'support.cancelAndNotify':      'إلغاء الحجز وإشعار الموظف',
  'support.resolveRequest':       'البت في طلب المشرف — تم التوفير',
  'support.cancelRequest':        'البت في طلب المشرف — إلغاء الحجز',
  'support.handleSupervisorRequests': 'تحديث طلبات الدعم كمشرف (مسار /supervisor/support-requests)',
  // الأقسام
  'departments.view':   'عرض الأقسام',
  'departments.add':    'إضافة قسم',
  'departments.edit':   'تعديل قسم',
  'departments.delete': 'حذف قسم',
  // المنتجات (الإدارة)
  'products.view':   'عرض المنتجات',
  'products.add':    'إضافة منتج',
  'products.edit':   'تعديل منتج',
  'products.delete': 'حذف منتج',
  // الموظفين (المستخدمين)
  'users.view':   'عرض قائمة الموظفين',
  'users.add':    'إضافة موظف',
  'users.edit':   'تعديل موظف',
  'users.delete': 'حذف موظف',
  // الفعاليات والخدمات
  'services.view':          'عرض الخدمات',
  'services.add':           'إضافة خدمة/فعالية',
  'services.edit':          'تعديل خدمة/فعالية',
  'services.delete':        'حذف خدمة/فعالية',
  // خدمات نموذج الحجز (قائمة "اختر الخدمة" في الحجز)
  'booking_services.view':   'عرض خدمات الحجز (قائمة نموذج الحجز)',
  'booking_services.add':    'إضافة خدمة للحجز',
  'booking_services.edit':   'تعديل خدمة الحجز',
  'booking_services.delete': 'حذف خدمة الحجز',
  'services.galleryAdd':    'إضافة صورة لمعرض الأعمال',
  'services.galleryEdit':   'تغيير صورة من المعرض',
  'services.galleryDelete': 'حذف صورة من المعرض',
  'services.virtualAdd':    'إضافة فعالية افتراضية',
  'services.virtualEdit':   'تعديل فعالية افتراضية',
  'services.virtualDelete': 'حذف فعالية افتراضية',
  // المدونة
  'blog.view':   'عرض المقالات',
  'blog.add':    'إضافة مقال',
  'blog.edit':   'تعديل مقال',
  'blog.delete': 'حذف مقال',
  // تحسين محركات البحث (SEO)
  'seo.view': 'عرض إعدادات السيو',
  'seo.edit': 'تعديل إعدادات السيو',
  // الصلاحيات
  'permissions.view': 'عرض صلاحيات المستخدمين',
  'permissions.edit': 'تعديل دور/صلاحية أي مستخدم',
  // المرفقات
  'attachments.upload': 'رفع مرفقات الملاحظات',
  'attachments.edit': 'استبدال مرفقات الملاحظات',
};

// مجموعات الصلاحيات للعرض في واجهة الإدارة
export const PERMISSION_GROUPS = [
  { label: 'المشاريع',             keys: ['bookings.view','bookings.viewAssigned','bookings.add','bookings.edit','bookings.delete','bookings.changeStatus','bookings.completeAssigned','bookings.reviewCompletion','bookings.editTaskDate','bookings.registry'] },
  { label: 'الحشود والدعوات',       keys: ['crowds.manage'] },
  { label: 'الحضور',               keys: ['attendance.scan'] },
  { label: 'المهام',               keys: ['tasks.add','tasks.edit','tasks.delete','tasks.changeStatus'] },
  { label: 'المنتجات وحجز الموارد', keys: ['resources.viewTable','resources.book','resources.requestMissing','resources.requestBooked','resources.notes','resources.acknowledgment'] },
  { label: 'نظام طلبات الدعم',     keys: ['support.viewEmployeeRequests','support.escalateToAdmin','support.notifyEmployee','support.cancelAndNotify','support.handleSupervisorRequests','support.resolveRequest','support.cancelRequest'] },
  { label: 'الأقسام',              keys: ['departments.view','departments.add','departments.edit','departments.delete'] },
  { label: 'المنتجات (الإدارة)',   keys: ['products.view','products.add','products.edit','products.delete'] },
  { label: 'الموظفين',             keys: ['users.view','users.add','users.edit','users.delete'] },
  { label: 'الفعاليات والخدمات',   keys: ['services.view','services.add','services.edit','services.delete','booking_services.view','booking_services.add','booking_services.edit','booking_services.delete','services.galleryAdd','services.galleryEdit','services.galleryDelete','services.virtualAdd','services.virtualEdit','services.virtualDelete'] },
  { label: 'المدونة',              keys: ['blog.view','blog.add','blog.edit','blog.delete'] },
  { label: 'تحسين محركات البحث',   keys: ['seo.view','seo.edit'] },
  { label: 'الصلاحيات',            keys: ['permissions.view','permissions.edit'] },
  { label: 'المرفقات',              keys: ['attachments.upload', 'attachments.edit'] },
];

// الصلاحيات الافتراضية لكل دور
const allTrue = Object.fromEntries(Object.keys(ALL_PERMISSIONS).map((k) => [k, true]));

export const DEFAULT_ROLE_PERMISSIONS = {
  super_admin: { ...allTrue },
  admin: {
    'bookings.view': true, 'bookings.add': true, 'bookings.edit': true, 'bookings.delete': true, 'bookings.changeStatus': true, 'bookings.reviewCompletion': true, 'bookings.editTaskDate': true, 'bookings.registry': true,
    'crowds.manage': true,
    'attendance.scan': true,
    'tasks.add': true, 'tasks.edit': true, 'tasks.delete': true, 'tasks.changeStatus': true,
    'resources.viewTable': true, 'resources.book': false, 'resources.requestMissing': false, 'resources.requestBooked': false, 'resources.notes': false, 'resources.acknowledgment': false,
    'support.viewEmployeeRequests': true, 'support.escalateToAdmin': false, 'support.notifyEmployee': false, 'support.cancelAndNotify': false, 'support.handleSupervisorRequests': false, 'support.resolveRequest': true, 'support.cancelRequest': true,
    'departments.view': true, 'departments.add': true, 'departments.edit': true, 'departments.delete': true,
    'products.view': true, 'products.add': true, 'products.edit': true, 'products.delete': true,
    'users.view': true, 'users.add': true, 'users.edit': true, 'users.delete': true,
    'services.view': true, 'services.add': true, 'services.edit': true, 'services.delete': true,
    'booking_services.view': true, 'booking_services.add': true, 'booking_services.edit': true, 'booking_services.delete': true,
    'services.galleryAdd': true, 'services.galleryEdit': true, 'services.galleryDelete': true, 'services.virtualAdd': true, 'services.virtualEdit': true, 'services.virtualDelete': true,
    'blog.view': true, 'blog.add': true, 'blog.edit': true, 'blog.delete': true,
    'seo.view': true, 'seo.edit': true,
    'permissions.view': false, 'permissions.edit': false,
    'attachments.upload': true,
    'attachments.edit': true,
  },
  supervisor: {
    'bookings.view': true, 'bookings.add': false, 'bookings.edit': true, 'bookings.delete': false, 'bookings.changeStatus': false, 'bookings.reviewCompletion': true, 'bookings.editTaskDate': true, 'bookings.registry': true,
    'crowds.manage': true,
    'attendance.scan': true,
    'tasks.add': true, 'tasks.edit': true, 'tasks.delete': true, 'tasks.changeStatus': true,
    'resources.viewTable': true, 'resources.book': false, 'resources.requestMissing': false, 'resources.requestBooked': false, 'resources.notes': false, 'resources.acknowledgment': false,
    'support.viewEmployeeRequests': true, 'support.escalateToAdmin': true, 'support.notifyEmployee': true, 'support.cancelAndNotify': true, 'support.handleSupervisorRequests': true, 'support.resolveRequest': false, 'support.cancelRequest': false,
    'departments.view': false, 'departments.add': false, 'departments.edit': false, 'departments.delete': false,
    'products.view': false, 'products.add': false, 'products.edit': false, 'products.delete': false,
    'users.view': true, 'users.add': false, 'users.edit': false, 'users.delete': false,
    'services.view': true, 'services.add': true, 'services.edit': true, 'services.delete': true,
    'booking_services.view': true, 'booking_services.add': true, 'booking_services.edit': true, 'booking_services.delete': true,
    'services.galleryAdd': true, 'services.galleryEdit': true, 'services.galleryDelete': true, 'services.virtualAdd': true, 'services.virtualEdit': true, 'services.virtualDelete': true,
    'blog.view': true, 'blog.add': true, 'blog.edit': true, 'blog.delete': true,
    'permissions.view': false, 'permissions.edit': false,
    'attachments.upload': true,
    'attachments.edit': true,
  },
  employee: {
    'bookings.view': false, 'bookings.viewAssigned': true, 'bookings.add': false, 'bookings.edit': false, 'bookings.delete': false, 'bookings.changeStatus': false, 'bookings.completeAssigned': true, 'bookings.editTaskDate': false,
    'crowds.manage': false,
    'attendance.scan': false,
    'tasks.add': false, 'tasks.edit': false, 'tasks.delete': false, 'tasks.changeStatus': false,
    'resources.viewTable': true, 'resources.book': true, 'resources.requestMissing': true, 'resources.requestBooked': true, 'resources.notes': true, 'resources.acknowledgment': true,
    'support.viewEmployeeRequests': false, 'support.escalateToAdmin': false, 'support.notifyEmployee': false, 'support.cancelAndNotify': false, 'support.handleSupervisorRequests': false, 'support.resolveRequest': false, 'support.cancelRequest': false,
    'departments.view': false, 'departments.add': false, 'departments.edit': false, 'departments.delete': false,
    'products.view': false, 'products.add': false, 'products.edit': false, 'products.delete': false,
    'users.view': false, 'users.add': false, 'users.edit': false, 'users.delete': false,
    'services.view': false, 'services.add': false, 'services.edit': false, 'services.delete': false,
    'booking_services.view': false, 'booking_services.add': false, 'booking_services.edit': false, 'booking_services.delete': false,
    'services.galleryAdd': false, 'services.galleryEdit': false, 'services.galleryDelete': false, 'services.virtualAdd': false, 'services.virtualEdit': false, 'services.virtualDelete': false,
    'blog.view': false, 'blog.add': false, 'blog.edit': false, 'blog.delete': false,
    'permissions.view': false, 'permissions.edit': false,
    'attachments.upload': true,
    'attachments.edit': true,
  },
  // دور متدرب: افتراضياً بدون صلاحيات، يُضبط من شاشة الأدوار إن لزم
  intern: {},
};
