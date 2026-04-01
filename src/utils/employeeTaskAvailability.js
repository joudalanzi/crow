import { TASK_STATUS } from '../constants/roles';

/**
 * تعارض جداول الموظفين بين المهام: تاريخ بداية/نهاية + وقت يومي (بداية–نهاية).
 * نفس الفكرة: يومان في نفس النطاق الزمني + تداخل أوقات في ذلك اليوم = غير متاح.
 */

/**
 * مهام مكتملة أو ملغاة لا تحجز الموظف.
 * مهام مرتبطة بحجز حُذف من الواجهة (قائمة الحجوزات الحالية) لا تُحسب — تُمرَّر validBookingIds.
 */
export function taskCountsForAvailabilityConflict(task, options) {
  if (!task || typeof task !== 'object') return false;
  const st = String(task.status || '').toLowerCase();
  if (st === TASK_STATUS.COMPLETED || st === TASK_STATUS.CANCELLED) return false;

  const hasBooking = task.bookingId != null && String(task.bookingId).trim() !== '';
  const hasProject = task.projectId != null && String(task.projectId).trim() !== '';
  if (!hasBooking && !hasProject) return false;

  const ids = options?.validBookingIds;
  if (ids instanceof Set && task.bookingId != null && String(task.bookingId).trim() !== '') {
    const bid = String(task.bookingId);
    if (!ids.has(bid)) return false;
  }

  return true;
}

export function parseTimeToMinutes(hhmm) {
  if (hhmm == null || typeof hhmm !== 'string') return null;
  const m = String(hhmm).trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (!m) return null;
  const h = parseInt(m[1], 10);
  const mi = parseInt(m[2], 10);
  if (h > 23 || mi > 59 || Number.isNaN(h) || Number.isNaN(mi)) return null;
  return h * 60 + mi;
}

/** نطاق الدقائق ليوم واحد؛ بدون وقت = اليوم كاملاً (متوافق مع TaskEmployeeWindowOverlap في الباكند) */
function dayMinutesRange(time, timeEnd) {
  const ts = parseTimeToMinutes(time);
  const te = parseTimeToMinutes(timeEnd);
  if (ts == null && te == null) return [0, 24 * 60];
  const start = ts ?? 0;
  let end = te ?? start;
  if (timeEnd == null || String(timeEnd).trim() === '') {
    if (ts != null) end = start + 1;
  }
  if (end < start) end = start + 1;
  return [start, end];
}

function dateRangesOverlap(s1, e1, s2, e2) {
  if (!s1 || !s2) return false;
  const a1 = s1 <= e1 ? s1 : e1;
  const a2 = s1 <= e1 ? e1 : s1;
  const b1 = s2 <= e2 ? s2 : e2;
  const b2 = s2 <= e2 ? e2 : s2;
  const start = a1 > b1 ? a1 : b1;
  const end = a2 < b2 ? a2 : b2;
  return start <= end;
}

/** هل تتداخل فترتا تاريخ مع نفس نمط الوقت اليومي؟ */
export function taskScheduleWindowsOverlap(w1, w2) {
  const s1 = w1.startDate || '';
  const e1 = w1.endDate || s1 || '';
  const s2 = w2.startDate || '';
  const e2 = w2.endDate || s2 || '';
  if (!s1 || !s2) return false;
  if (!dateRangesOverlap(s1, e1, s2, e2)) return false;
  const [a0, a1] = dayMinutesRange(w1.time, w1.timeEnd);
  const [b0, b1] = dayMinutesRange(w2.time, w2.timeEnd);
  return a0 < b1 && b0 < a1;
}

/** مهمة من شكل الواجهة (mapApiTask) */
export function taskToWindow(task) {
  return {
    startDate: task.startDate || '',
    endDate: task.endDate || task.startDate || '',
    time: task.time || '',
    timeEnd: task.timeEnd ?? task.time_end ?? '',
  };
}

/** نافذة الموظف المحدد إن وُجدت في employeeSchedules، وإلا نافذة المهمة العامة */
export function taskToWindowForEmployee(task, employeeId) {
  const eid = String(employeeId);
  const es = task.employeeSchedules && (task.employeeSchedules[eid] || task.employeeSchedules[employeeId]);
  if (es && (es.startDate || es.endDate || es.time || es.timeEnd)) {
    return {
      startDate: es.startDate || '',
      endDate: es.endDate || es.startDate || '',
      time: es.time || '',
      timeEnd: es.timeEnd || '',
    };
  }
  return taskToWindow(task);
}

/**
 * هل الموظف متاح لهذه الفترة مقارنة ببقية المهام؟
 * @param {string} employeeId
 * @param {{ startDate, endDate, time, timeEnd }} proposed
 * @param {Array} tasks قائمة مهام الواجهة
 * @param {string|null} excludeTaskId مهمة يُستثنى (تعديل)
 * @param {{ validBookingIds?: Set<string> }} [options]
 */
export function isEmployeeAvailableForWindow(employeeId, proposed, tasks, excludeTaskId, options) {
  const eid = String(employeeId);
  const win = {
    startDate: proposed.startDate || '',
    endDate: proposed.endDate || proposed.startDate || '',
    time: proposed.time || '',
    timeEnd: proposed.timeEnd || '',
  };
  if (!win.startDate) return { ok: true };

  for (const t of tasks || []) {
    if (excludeTaskId != null && String(t.id) === String(excludeTaskId)) continue;
    if (!taskCountsForAvailabilityConflict(t, options)) continue;
    const ids = Array.isArray(t.assignedEmployeeIds) ? t.assignedEmployeeIds : [];
    const primary = t.assignedEmployeeId ? [String(t.assignedEmployeeId)] : [];
    const all = [...new Set([...ids, ...primary].map(String))];
    if (!all.includes(eid)) continue;
    const tw = taskToWindowForEmployee(t, eid);
    if (taskScheduleWindowsOverlap(win, tw)) {
      return {
        ok: false,
        conflictTask: t,
        message: `غير متاح: يتعارض مع مهمة «${t.name || t.id}» في نفس الفترة.`,
      };
    }
  }
  return { ok: true };
}

/**
 * التحقق من جميع الموظفين المختارين قبل الحفظ.
 * `proposedByEmployee`: إما خريطة `{ [employeeId]: { startDate, endDate, time, timeEnd } }` أو كائن موحّد لكل الموظفين.
 */
export function validateEmployeesForProposedTask(assignedIds, proposedByEmployee, tasks, excludeTaskId, options) {
  const ids = Array.isArray(assignedIds) ? assignedIds.filter(Boolean) : [];
  for (const id of ids) {
    const sid = String(id);
    let proposed = proposedByEmployee;
    if (
      proposedByEmployee &&
      typeof proposedByEmployee === 'object' &&
      (Object.prototype.hasOwnProperty.call(proposedByEmployee, sid) ||
        Object.prototype.hasOwnProperty.call(proposedByEmployee, id))
    ) {
      proposed = proposedByEmployee[sid] ?? proposedByEmployee[id];
    }
    const r = isEmployeeAvailableForWindow(
      id,
      proposed || { startDate: '', endDate: '', time: '', timeEnd: '' },
      tasks,
      excludeTaskId,
      options
    );
    if (!r.ok) return r;
  }
  return { ok: true };
}
