import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useAppData } from '../context/AppDataContext';
import { useAuth } from '../context/AuthContext';
import { adminApi } from '../utils/api';
import { ROLE_LABELS } from '../constants/roles';
import { getBookingStatusLabel } from '../utils/bookingDisplay';
import styles from './AdminDashboard.module.css';

const STATUS_OPTIONS_BOOKING = [
  { value: 'pending', label: 'قيد المراجعة' },
  { value: 'in_progress', label: 'قيد التنفيذ' },
  { value: 'completed', label: 'مكتمل' },
  { value: 'cancelled', label: 'ملغي' },
];

const FILTERS = [
  { value: 'all', label: 'الكل' },
  { value: 'pending', label: 'قيد المراجعة' },
  { value: 'in_progress', label: 'قيد التنفيذ' },
  { value: 'completed', label: 'مكتمل' },
  { value: 'cancelled', label: 'ملغي' },
];

/** ترتيب مجموعات القائمة المنسدلة كما في سجل المشاريع (حسب الحالة) */
const REGISTRY_STATUS_ORDER = ['pending', 'in_progress', 'completed', 'cancelled'];

function registryStatusBucket(status) {
  const raw = String(status || 'pending').toLowerCase();
  if (raw === 'under_review' || raw === 'pending') return 'pending';
  if (REGISTRY_STATUS_ORDER.includes(raw)) return raw;
  return 'pending';
}

function bookingsByStatusGroups(list) {
  const buckets = Object.fromEntries(REGISTRY_STATUS_ORDER.map((k) => [k, []]));
  for (const b of list || []) {
    const key = registryStatusBucket(b.status);
    buckets[key].push(b);
  }
  return REGISTRY_STATUS_ORDER.map((key) => ({
    key,
    label: STATUS_OPTIONS_BOOKING.find((o) => o.value === key)?.label || key,
    items: buckets[key],
  })).filter((g) => g.items.length > 0);
}

function productBookingStatusLabel(s) {
  if (!s) return '—';
  if (s === 'reserved') return 'محجوز';
  if (s === 'returned') return 'مُعاد';
  return String(s);
}

function initialsFromName(name) {
  if (!name || typeof name !== 'string') return '?';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2);
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function roleLabel(role) {
  if (!role) return '—';
  return ROLE_LABELS[role] || role;
}

/** رسالة فراغ أوضح عند اختيار حجز محدد (المصدر: filter_stats من الـ API) */
function emptyRegistryHint({ registryStatus, projectScope, filterStats }) {
  const generic = 'لا توجد حجوزات موارد مرتبطة بمهام في النطاق المحدد.';
  if (registryStatus !== 'all' || projectScope === '' || !filterStats) {
    return generic;
  }
  const t = Number(filterStats.tasks_for_booking ?? 0);
  const pb = Number(filterStats.product_bookings_for_booking ?? 0);
  if (t === 0) {
    return 'لا توجد مهام مرتبطة بهذا الحجز (booking_id) في النظام. من «المشاريع» أضف مهمة للمشروع أو تأكد أن المهام مربوطة بهذا الحجز وليس بمشروع داخلي فقط.';
  }
  if (pb === 0) {
    return 'المشروع موجود والمهام قد تكون موجودة، لكن لم يُحجَز أي منتج على المهام بعد. افتح «المشاريع» → المشروع → المهام → جدول المنتجات واحجز الموارد (مايك، كاميرا، …).';
  }
  return generic;
}

/** أرقام البطاقات = نفس سطور الجدول المعروضة (تتبع فلتر المشروع + حالة المشروع) */
function computeSummaryFromEmployees(employees) {
  const s = { total: 0, pending: 0, in_progress: 0, completed: 0, cancelled: 0 };
  for (const block of employees || []) {
    for (const r of block.rows || []) {
      s.total++;
      const key = r.registry_status;
      if (key && Object.prototype.hasOwnProperty.call(s, key)) {
        s[key]++;
      }
    }
  }
  return s;
}

export default function BookingRegistryTab() {
  const { bookings = [], refreshBookingsFromAPI } = useAppData();
  const { hasPermission } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [payload, setPayload] = useState(null);
  const [registryStatus, setRegistryStatus] = useState('all');
  /** '' = كل المشاريع، وإلا id حجز العميل */
  const [projectScope, setProjectScope] = useState('');
  const [expanded, setExpanded] = useState(() => new Set());

  useEffect(() => {
    if (
      hasPermission('bookings.view') ||
      hasPermission('bookings.viewAssigned') ||
      hasPermission('bookings.registry')
    ) {
      refreshBookingsFromAPI?.({ forRegistry: true });
    }
  }, [refreshBookingsFromAPI, hasPermission]);

  useEffect(() => {
    const ids = new Set((bookings || []).map((b) => String(b.id)));
    if (projectScope !== '' && !ids.has(projectScope)) {
      setProjectScope('');
    }
  }, [bookings, projectScope]);

  const projectGroups = useMemo(() => bookingsByStatusGroups(bookings), [bookings]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setPayload(null);
    try {
      const opts = {};
      if (projectScope !== '') {
        opts.booking_id = projectScope;
      }
      const res = await adminApi.bookingRegistry(registryStatus, opts);
      setPayload(res);
      const emps = Array.isArray(res?.employees) ? res.employees : [];
      setExpanded(new Set(emps.map((b) => String(b?.employee?.id)).filter(Boolean)));
    } catch (e) {
      setError(e?.data?.message || e?.message || 'تعذّر تحميل سجل الحجوزات');
      setPayload(null);
    } finally {
      setLoading(false);
    }
  }, [registryStatus, projectScope]);

  useEffect(() => {
    load();
  }, [load]);

  const employees = Array.isArray(payload?.employees) ? payload.employees : [];
  const summary = useMemo(() => computeSummaryFromEmployees(employees), [employees]);

  const toggleExpanded = (id) => {
    const k = String(id);
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });
  };

  return (
    <section className={styles.section}>
      <div className={styles.bookingRegistryProjectRow}>
        <label className={styles.bookingRegistryProjectLabel}>
          <span>المشروع</span>
          <select
            className={styles.bookingRegistryProjectSelect}
            value={projectScope}
            onChange={(e) => setProjectScope(e.target.value)}
          >
            <option value="">كل المشاريع</option>
            {projectGroups.map((g) => (
              <optgroup key={g.key} label={g.label}>
                {g.items.map((b) => (
                  <option key={String(b.id)} value={String(b.id)}>
                    {`${b.name || b.subject || 'مشروع'} (#${b.id})`}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
      </div>

      <div className={styles.bookingRegistryFilters}>
        {FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            className={`${styles.bookingRegistryFilterBtn} ${registryStatus === f.value ? styles.bookingRegistryFilterBtnActive : ''}`}
            onClick={() => setRegistryStatus(f.value)}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className={styles.bookingRegistrySummaryGrid} aria-busy={loading}>
        <div className={styles.bookingRegistrySummaryCard}>
          <span className={styles.bookingRegistrySummaryLabel}>إجمالي السجلات</span>
          <span className={`${styles.bookingRegistrySummaryNum} ${styles.bookingRegistryNumTotal}`}>
            {loading ? '…' : summary.total}
          </span>
        </div>
        <div className={styles.bookingRegistrySummaryCard}>
          <span className={styles.bookingRegistrySummaryLabel}>قيد المراجعة</span>
          <span className={`${styles.bookingRegistrySummaryNum} ${styles.bookingRegistryNumPending}`}>
            {loading ? '…' : summary.pending}
          </span>
        </div>
        <div className={styles.bookingRegistrySummaryCard}>
          <span className={styles.bookingRegistrySummaryLabel}>قيد التنفيذ</span>
          <span className={`${styles.bookingRegistrySummaryNum} ${styles.bookingRegistryNumProgress}`}>
            {loading ? '…' : summary.in_progress}
          </span>
        </div>
        <div className={styles.bookingRegistrySummaryCard}>
          <span className={styles.bookingRegistrySummaryLabel}>مكتمل</span>
          <span className={`${styles.bookingRegistrySummaryNum} ${styles.bookingRegistryNumDone}`}>
            {loading ? '…' : summary.completed}
          </span>
        </div>
        <div className={styles.bookingRegistrySummaryCard}>
          <span className={styles.bookingRegistrySummaryLabel}>ملغي</span>
          <span className={`${styles.bookingRegistrySummaryNum} ${styles.bookingRegistryNumCancelled}`}>
            {loading ? '…' : summary.cancelled}
          </span>
        </div>
      </div>

      {loading && <p className={styles.empty}>جاري التحميل…</p>}
      {error && (
        <p className={styles.empty} role="alert">
          {error}
        </p>
      )}
      {!loading && !error && employees.length === 0 && (
        <p className={styles.empty}>
          {emptyRegistryHint({
            registryStatus,
            projectScope,
            filterStats: payload?.filter_stats,
          })}
        </p>
      )}

      {!loading && !error && employees.length > 0 && (
        <div className={styles.bookingRegistryEmployeeList}>
          <h4 className={styles.bookingRegistrySubTitle}>الموظفون وحجوزاتهم</h4>
          {employees.map((block) => {
            const emp = block.employee;
            const eid = emp?.id;
            const open = expanded.has(String(eid));
            const rows = Array.isArray(block.rows) ? block.rows : [];
            return (
              <div key={String(eid)} className={styles.bookingRegistryEmployeeCard}>
                <button
                  type="button"
                  className={styles.bookingRegistryEmployeeHead}
                  onClick={() => toggleExpanded(eid)}
                  aria-expanded={open}
                >
                  <span className={styles.bookingRegistryAvatar} aria-hidden>
                    {initialsFromName(emp?.name)}
                  </span>
                  <span className={styles.bookingRegistryEmployeeMeta}>
                    <span className={styles.bookingRegistryEmployeeName}>{emp?.name || emp?.email || `#${eid}`}</span>
                    <span className={styles.bookingRegistryEmployeeRole}>{roleLabel(emp?.role)}</span>
                  </span>
                  <span className={styles.bookingRegistryEmployeeCount}>
                    {rows.length} {rows.length === 1 ? 'سجل' : 'سجلات'}
                  </span>
                  <span className={styles.bookingRegistryChevron} style={{ transform: open ? 'rotate(180deg)' : 'none' }}>
                    ▾
                  </span>
                </button>
                {open && (
                  <div className={styles.tableWrap}>
                    <table className={`${styles.table} ${styles.bookingRegistryTable}`}>
                      <thead>
                        <tr>
                          <th>المشروع / الحجز</th>
                          <th>المهمة</th>
                          <th>العنصر (المنتج)</th>
                          <th>التاريخ</th>
                          <th>الوقت</th>
                          <th>الكمية</th>
                          <th>حالة المشروع</th>
                          <th>حالة حجز المنتج</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((r, idx) => (
                          <tr key={`${r.product_booking_id ?? 'task'}-${r.task_id}-${idx}`}>
                            <td>{r.project_label || '—'}</td>
                            <td>{r.task_name || '—'}</td>
                            <td>
                              {r.product_name || '—'}
                              {r.product_category ? (
                                <span className={styles.bookingRegistryMuted}> ({r.product_category})</span>
                              ) : null}
                            </td>
                            <td>
                              {r.date_from || '—'}
                              {r.date_to && r.date_to !== r.date_from ? ` → ${r.date_to}` : ''}
                            </td>
                            <td>
                              {r.time_from || '—'}
                              {r.time_to ? ` – ${r.time_to}` : ''}
                            </td>
                            <td>{r.quantity != null ? r.quantity : '—'}</td>
                            <td>
                              <span
                                className={styles.bookingRegistryStatusPill}
                                data-st={r.registry_status || r.booking_status || ''}
                              >
                                {getBookingStatusLabel(
                                  r.registry_status || r.booking_status,
                                  STATUS_OPTIONS_BOOKING
                                )}
                              </span>
                            </td>
                            <td>{productBookingStatusLabel(r.product_booking_status)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
