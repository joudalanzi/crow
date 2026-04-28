/** عرض مشروع (حجز) كما يطلب المنتج: #المعرّف — الاسم */
export function formatProjectTitle(booking) {
  if (!booking) return '';
  const id = booking.id != null ? String(booking.id) : '';
  const name = (booking.name || '').trim() || '—';
  return id ? `#${id} - ${name}` : name;
}

export function getBookingStatusLabel(status, statusOptions) {
  const found = statusOptions.find((o) => o.value === status);
  return found?.label || status || '—';
}

/** يربط قيمة الحالة بصنف الشارة في CSS Modules */
export function bookingStatusBadgeClass(status, styles) {
  const map = {
    pending: styles.bookingStatusPending,
    under_review: styles.bookingStatusPending,
    in_progress: styles.bookingStatusInProgress,
    confirmed: styles.bookingStatusConfirmed,
    completed: styles.bookingStatusCompleted,
    cancelled: styles.bookingStatusCancelled,
  };
  return map[status] || styles.bookingStatusOther;
}

/** تنسيق وقت نسبي بالعربية عند توفر تاريخ ISO */
export function formatRelativeTimeAr(iso) {
  if (iso == null || iso === '') return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  try {
    const diffSec = Math.round((d.getTime() - Date.now()) / 1000);
    const rtf = new Intl.RelativeTimeFormat('ar', { numeric: 'auto' });
    const abs = Math.abs(diffSec);
    if (abs < 45) return rtf.format(Math.round(diffSec), 'second');
    if (abs < 3600) return rtf.format(Math.round(diffSec / 60), 'minute');
    if (abs < 86400) return rtf.format(Math.round(diffSec / 3600), 'hour');
    if (abs < 604800) return rtf.format(Math.round(diffSec / 86400), 'day');
    if (abs < 2592000) return rtf.format(Math.round(diffSec / 604800), 'week');
    return d.toLocaleString('ar-SA');
  } catch {
    return d.toLocaleString('ar-SA');
  }
}

/**
 * سطر «آخر تحديث» من حقل last_activity كما يعيده الـ API (كائن أو نص).
 */
export function formatLastActivityLine(lastActivity) {
  if (lastActivity == null) return null;
  if (typeof lastActivity === 'string') {
    const s = lastActivity.trim();
    return s ? `آخر تحديث: ${s}` : null;
  }
  if (typeof lastActivity !== 'object') return null;
  const action = lastActivity.action ?? lastActivity.action_type ?? lastActivity.type ?? '';
  const by = lastActivity.performed_by ?? lastActivity.by ?? lastActivity.user_name ?? lastActivity.user ?? '';
  const ts =
    lastActivity.timestamp ??
    lastActivity.at ??
    lastActivity.created_at ??
    lastActivity.updated_at ??
    '';
  const rel = ts ? formatRelativeTimeAr(ts) : '';
  return `آخر تحديث: ${action} — ${by}${rel ? `، ${rel}` : ''}`;
}

function parseLastActivityTimestamp(lastActivity) {
  if (lastActivity == null) return null;
  if (typeof lastActivity === 'string') return null;
  if (typeof lastActivity !== 'object') return null;
  const ts =
    lastActivity.timestamp ?? lastActivity.at ?? lastActivity.created_at ?? lastActivity.updated_at ?? '';
  if (!ts) return null;
  const d = new Date(ts);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** سطر قصير للجدول (بدون بادئة «آخر تحديث») */
export function formatLastActivityTableLine(lastActivity) {
  if (lastActivity == null) return null;
  if (typeof lastActivity === 'string') {
    const s = lastActivity.trim();
    return s || null;
  }
  if (typeof lastActivity !== 'object') return null;
  const action = lastActivity.action ?? lastActivity.action_type ?? lastActivity.type ?? '';
  const by = lastActivity.performed_by ?? lastActivity.by ?? lastActivity.user_name ?? lastActivity.user ?? '';
  const ts =
    lastActivity.timestamp ??
    lastActivity.at ??
    lastActivity.created_at ??
    lastActivity.updated_at ??
    '';
  const rel = ts ? formatRelativeTimeAr(ts) : '';
  const core = [action, by].filter(Boolean).join(' — ');
  if (!core && !rel) return null;
  return rel ? `${core || 'تحديث'} — ${rel}` : core;
}

function roleLabelAr(role) {
  if (role === 'supervisor') return 'مشرف';
  if (role === 'employee') return 'موظف';
  if (role === 'admin') return 'مدير';
  return '';
}

/**
 * آخر نشاط يظهر في عمود «آخر التحديثات»: يدمج last_activity من الـ API مع أحداث مستنتجة من المهام/المنتجات/التعليقات/الدعم.
 */
export function deriveBookingLastUpdates({
  booking,
  tasks = [],
  resources = [],
  productSelections = [],
  taskComments = [],
  supportRequests = [],
  users = [],
  userName,
}) {
  const bid = String(booking?.id ?? '');
  const nameOf = typeof userName === 'function' ? userName : (id) => String(id);
  const userById = (id) => (users || []).find((u) => String(u.id) === String(id));

  /** أولوية: من عدّل سجل المشروع في السيرفر (updated_by) — أوضح من نشاط المهام/التعليقات */
  const byName = (booking?.updatedByName || '').trim();
  if (byName) {
    const uAt = booking?.updatedAt;
    if (uAt) {
      const at = new Date(uAt);
      if (!Number.isNaN(at.getTime())) {
        const rel = formatRelativeTimeAr(at.toISOString());
        const title = formatProjectTitle(booking);
        const core = title
          ? `آخر من عدّل المشروع: ${byName} — ${title}`
          : `آخر من عدّل المشروع: ${byName}`;
        return rel ? `${core} — ${rel}` : core;
      }
    }
    const title = formatProjectTitle(booking);
    return title ? `آخر من عدّل المشروع: ${byName} — ${title}` : `آخر من عدّل المشروع: ${byName}`;
  }

  const candidates = [];

  const la = booking?.lastActivity;
  const laLine = formatLastActivityTableLine(la);
  const laTs = parseLastActivityTimestamp(la);
  if (laLine) {
    candidates.push({ at: laTs || new Date(0), text: laLine });
  }

  const bookingUpdatedAt = booking?.updatedAt;
  if (bookingUpdatedAt) {
    const at = new Date(bookingUpdatedAt);
    if (!Number.isNaN(at.getTime())) {
      const title = formatProjectTitle(booking);
      const text = title ? `آخر تعديل على ${title}` : 'آخر تعديل على المشروع';
      candidates.push({ at, text });
    }
  }

  const bookingTasks = (tasks || []).filter((t) => String(t.bookingId) === bid);
  const taskIdSet = new Set(bookingTasks.map((t) => t.id));

  for (const t of bookingTasks) {
    const raw = t.updatedAt || t.createdAt;
    const at = raw ? new Date(raw) : null;
    if (!at || Number.isNaN(at.getTime())) continue;
    const ids = Array.isArray(t.assignedEmployeeIds) ? t.assignedEmployeeIds : [];
    const names =
      ids.map((id) => nameOf(id)).filter(Boolean).join('، ') ||
      (t.assignedEmployeeId ? nameOf(t.assignedEmployeeId) : '') ||
      '—';
    candidates.push({
      at,
      text: `تم تحديث المهمة «${(t.name || '').trim() || 'مهمة'}» — تعيين الموظفين: ${names}`,
    });
  }

  for (const pb of productSelections || []) {
    if (!pb.taskId || !taskIdSet.has(String(pb.taskId))) continue;
    const raw = pb.updatedAt || pb.createdAt;
    const at = raw ? new Date(raw) : null;
    if (!at || Number.isNaN(at.getTime())) continue;
    const prod = (resources || []).find((r) => String(r.id) === String(pb.productId));
    const pname = (prod?.name || '').trim() || 'منتج';
    candidates.push({
      at,
      text: `تم حجز منتج «${pname}» (الكمية: ${pb.quantity ?? 1})`,
    });
  }

  for (const c of taskComments || []) {
    if (!c.taskId || !taskIdSet.has(String(c.taskId))) continue;
    const at = new Date(c.createdAt || 0);
    if (Number.isNaN(at.getTime())) continue;
    const u = userById(c.userId);
    const rLabel = roleLabelAr(u?.role);
    const actor = nameOf(c.userId);
    const prefix =
      rLabel && actor
        ? `من ${rLabel} ${actor}`
        : actor
          ? `من ${actor}`
          : '';
    const snippet = (c.comment || '').replace(/\s+/g, ' ').trim().slice(0, 56);
    const tail = snippet ? (snippet.length >= 56 ? `${snippet}…` : snippet) : 'تعليق على المهمة';
    candidates.push({
      at,
      text: prefix ? `${prefix}: ${tail}` : tail,
    });
  }

  for (const sr of supportRequests || []) {
    if (!sr.taskId || !taskIdSet.has(String(sr.taskId))) continue;
    const raw = sr.updatedAt || sr.createdAt;
    const at = raw ? new Date(raw) : new Date(sr.createdAt || 0);
    if (Number.isNaN(at.getTime())) continue;
    const head = (sr.title || sr.message || 'طلب دعم').replace(/\s+/g, ' ').trim().slice(0, 70);
    candidates.push({ at, text: `طلب دعم: ${head}${head.length >= 70 ? '…' : ''}` });
  }

  const valid = candidates.filter((c) => c.at && !Number.isNaN(c.at.getTime()));
  if (!valid.length) return '—';
  valid.sort((a, b) => b.at - a.at);
  const best = valid[0];
  const rel = formatRelativeTimeAr(best.at.toISOString());
  return rel ? `${best.text} — ${rel}` : best.text;
}

/**
 * نفس منطق deriveBookingLastUpdates لكن يرجّع تاريخ (Date) لآخر تحديث بدل النص.
 * يفيد لترتيب المشاريع بالأحدث أولاً.
 */
export function deriveBookingLastUpdateAt({
  booking,
  tasks = [],
  resources = [],
  productSelections = [],
  taskComments = [],
  supportRequests = [],
  users = [],
  userName,
}) {
  const bid = String(booking?.id ?? '');
  const nameOf = typeof userName === 'function' ? userName : (id) => String(id);
  const userById = (id) => (users || []).find((u) => String(u.id) === String(id));

  // updated_by + updatedAt (أولوية واضحة من السيرفر)
  const byName = (booking?.updatedByName || '').trim();
  if (byName) {
    const uAt = booking?.updatedAt;
    if (uAt) {
      const at = new Date(uAt);
      if (!Number.isNaN(at.getTime())) return at;
    }
  }

  const candidates = [];

  const la = booking?.lastActivity;
  const laTs = parseLastActivityTimestamp(la);
  if (laTs) candidates.push(laTs);

  const bookingUpdatedAt = booking?.updatedAt;
  if (bookingUpdatedAt) {
    const at = new Date(bookingUpdatedAt);
    if (!Number.isNaN(at.getTime())) candidates.push(at);
  }

  const bookingTasks = (tasks || []).filter((t) => String(t.bookingId) === bid);
  const taskIdSet = new Set(bookingTasks.map((t) => t.id));

  for (const t of bookingTasks) {
    const raw = t.updatedAt || t.createdAt;
    const at = raw ? new Date(raw) : null;
    if (at && !Number.isNaN(at.getTime())) candidates.push(at);
  }

  for (const pb of productSelections || []) {
    if (!pb.taskId || !taskIdSet.has(String(pb.taskId))) continue;
    const raw = pb.updatedAt || pb.createdAt;
    const at = raw ? new Date(raw) : null;
    if (at && !Number.isNaN(at.getTime())) candidates.push(at);
  }

  for (const c of taskComments || []) {
    if (!c.taskId || !taskIdSet.has(String(c.taskId))) continue;
    const at = new Date(c.createdAt || 0);
    if (!Number.isNaN(at.getTime())) candidates.push(at);
  }

  for (const sr of supportRequests || []) {
    if (!sr.taskId || !taskIdSet.has(String(sr.taskId))) continue;
    const raw = sr.updatedAt || sr.createdAt;
    const at = raw ? new Date(raw) : new Date(sr.createdAt || 0);
    if (!Number.isNaN(at.getTime())) candidates.push(at);
  }

  // userById/nameOf فقط للمطابقة المستقبلية (يبقى هنا لتناسق التوقيع)
  void nameOf;
  void userById;
  void resources;

  if (!candidates.length) return null;
  candidates.sort((a, b) => b - a);
  return candidates[0] || null;
}
