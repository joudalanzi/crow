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
