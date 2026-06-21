import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { adminApi, normalizeCrowdListResponse } from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { useAdminProjectsList, getProjectDisplayLabel } from '../hooks/useAdminProjectsList';
import styles from './AdminDashboard.module.css';

function fmt(dt) {
  if (!dt) return '—';
  try {
    return new Date(dt).toLocaleString('ar-SA', { dateStyle: 'short', timeStyle: 'short' });
  } catch {
    return String(dt);
  }
}

export default function AttendanceAdminTab({ bookingId = '', onSelectBooking }) {
  const { hasPermission } = useAuth();
  const canUse = hasPermission('attendance.scan');
  const { projects, projectsLoading, projectsError, bookingLabel, canSeeAllProjects } =
    useAdminProjectsList(bookingId);

  const [invitationIdQuery, setInvitationIdQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [rows, setRows] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [stats, setStats] = useState({ total: 0, allowed: 0, rejected: 0, invited: 0, scanned: 0 });
  const [invPage, setInvPage] = useState(1);
  const [invPageLoading, setInvPageLoading] = useState(false);
  const [invPageMeta, setInvPageMeta] = useState({ lastPage: 1, total: 0, perPage: 200 });
  const invPagesCacheRef = useRef(new Map());

  const title = useMemo(() => {
    if (!bookingId) return 'لوحة الحضور';
    if (bookingLabel) return `لوحة الحضور — ${bookingLabel}`;
    return `لوحة الحضور — مشروع #${bookingId}`;
  }, [bookingId, bookingLabel]);

  useEffect(() => {
    let cancelled = false;
    if (!canUse) {
      setLoading(false);
      setError('غير مصرح — لا تملك صلاحية الحضور.');
      return;
    }
    if (!bookingId) {
      setLoading(false);
      setError('');
      setRows([]);
      setStats((s) => ({ ...s, total: 0, allowed: 0, rejected: 0 }));
      return;
    }
    setLoading(true);
    setError('');
    adminApi
      .attendanceAttempts(bookingId, 200)
      .then((res) => {
        if (cancelled) return;
        setRows(Array.isArray(res?.data) ? res.data : []);
        setStats((s) => ({
          ...s,
          total: Number(res?.total) || 0,
          allowed: Number(res?.allowed) || 0,
          rejected: Number(res?.rejected) || 0,
        }));
      })
      .catch((e) => {
        if (cancelled) return;
        setError(e?.data?.message || 'تعذر تحميل لوحة الحضور.');
        setRows([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [bookingId, canUse]);

  useEffect(() => {
    if (!canUse || !bookingId) {
      setInvitations([]);
      setStats((s) => ({ ...s, invited: 0, scanned: 0 }));
      setInvPage(1);
      setInvPageMeta({ lastPage: 1, total: 0, perPage: 200 });
      try {
        invPagesCacheRef.current.clear();
      } catch (_) {}
      return;
    }
    setInvPage(1);
    try {
      invPagesCacheRef.current.clear();
    } catch (_) {}
  }, [bookingId, canUse]);

  useEffect(() => {
    let cancelled = false;
    if (!canUse || !bookingId) return;

    try {
      const cached = invPagesCacheRef.current.get(Number(invPage));
      if (cached && Array.isArray(cached.list)) {
        setInvitations(cached.list);
        if (cached.meta && typeof cached.meta === 'object') setInvPageMeta(cached.meta);
        setInvPageLoading(false);
        return () => {
          cancelled = true;
        };
      }
    } catch (_) {}

    setInvPageLoading(true);
    adminApi
      .crowdsList(bookingId, invPage, invPageMeta.perPage || 200)
      .then((res) => {
        if (cancelled) return;
        const list = normalizeCrowdListResponse(res);
        setInvitations(list);
        const scanned = list.filter((x) => x?.checked_in_at || (Number(x?.scan_count) || 0) > 0).length;
        const lastPage = Number(res?.last_page) || Number(res?.meta?.last_page) || invPageMeta.lastPage || 1;
        const total = Number(res?.total) || Number(res?.meta?.total) || invPageMeta.total || list.length;
        const perPage = Number(res?.per_page) || Number(res?.meta?.per_page) || invPageMeta.perPage || 200;
        setStats((s) => ({ ...s, invited: total || list.length, scanned }));
        const meta = { lastPage, total, perPage };
        setInvPageMeta(meta);
        try {
          invPagesCacheRef.current.set(Number(invPage), { list, meta });
        } catch (_) {}
      })
      .catch(() => {
        if (cancelled) return;
        setInvitations([]);
      })
      .finally(() => {
        if (!cancelled) setInvPageLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [bookingId, canUse, invPage, invPageMeta.perPage]);

  const handleProjectChange = (ev) => {
    const next = ev.target.value;
    if (!next || next === 'all') {
      onSelectBooking?.('');
      return;
    }
    onSelectBooking?.(String(next));
  };

  const openProject = (id) => {
    onSelectBooking?.(String(id ?? ''));
  };

  const displayedInvitations = useMemo(() => {
    const q = String(invitationIdQuery || '').trim();
    if (!bookingId) return [];
    if (!q) return invitations || [];
    return (invitations || []).filter((inv) => String(inv?.id ?? '').includes(q));
  }, [bookingId, invitations, invitationIdQuery]);

  const lastAttemptByInvitationId = useMemo(() => {
    const m = new Map();
    (rows || []).forEach((r) => {
      const k = r?.crowd_invitation_id != null ? String(r.crowd_invitation_id) : '';
      if (!k) return;
      if (!m.has(k)) m.set(k, r);
    });
    return m;
  }, [rows]);

  if (!canUse) {
    return (
      <section className={styles.section}>
        <h3 className={styles.sectionTitle}>لوحة الحضور</h3>
        <p className={styles.empty} role="alert">
          غير مصرح — لا تملك صلاحية الحضور.
        </p>
      </section>
    );
  }

  return (
    <section className={styles.section}>
      <div className={styles.attendanceHeaderRow}>
        <div>
          <h3 className={styles.sectionTitle}>{title}</h3>
          <p className={styles.sectionHint}>
            اختر مشروعاً لعرض الدعوات ومحاولات المسح. الماسح يفتح في صفحة منفصلة.
          </p>
        </div>
        {bookingId && (
          <Link
            className={styles.submitBtn}
            style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}
            to={`/admin/attendance/scanner?booking_id=${encodeURIComponent(String(bookingId))}`}
          >
            فتح الماسح
          </Link>
        )}
      </div>

      {canSeeAllProjects && (
        <div className={styles.surveyPickerRow}>
          <label className={styles.field}>
            <span>المشروع</span>
            <select
              className={styles.select}
              value={bookingId ? String(bookingId) : 'all'}
              onChange={handleProjectChange}
              disabled={projectsLoading && projects.length === 0}
              aria-label="اختيار مشروع لعرض لوحة الحضور"
            >
              <option value="all">كل المشاريع</option>
              {projects.map((b) => {
                const label = getProjectDisplayLabel(b);
                return (
                  <option key={b.id ?? label} value={String(b.id ?? '')}>
                    {label}
                  </option>
                );
              })}
            </select>
          </label>
          {projectsLoading && projects.length === 0 ? (
            <p className={styles.meta}>جاري تحميل المشاريع…</p>
          ) : projectsError ? (
            <p className={styles.empty} role="alert">
              {projectsError}
            </p>
          ) : null}
        </div>
      )}

      {!bookingId && canSeeAllProjects && (
        <>
          <p className={styles.sectionHint}>اختر مشروعاً لعرض محاولات الحضور الخاصة به.</p>
          {projectsError && !projectsLoading ? (
            <p className={styles.empty} role="alert">
              {projectsError}
            </p>
          ) : projectsLoading && projects.length === 0 ? (
            <p className={styles.empty}>جاري تحميل المشاريع…</p>
          ) : (
            <div className={styles.interfacePickerGrid}>
              {projects.length === 0 ? (
                <p className={styles.empty}>لا توجد مشاريع.</p>
              ) : (
                projects.map((b) => {
                  const label = getProjectDisplayLabel(b);
                  const sub =
                    b?.date || b?.event_date || b?.start_date || b?.created_at || '';
                  return (
                    <div key={b.id ?? label} className={styles.attendanceProjectCard}>
                      <button
                        type="button"
                        className={styles.interfaceCard}
                        onClick={() => openProject(b.id)}
                      >
                        <span className={styles.interfaceCardTitle}>{label}</span>
                        <span className={styles.interfaceCardPath}>
                          #{b.id ?? '—'}
                          {sub ? ` · ${String(sub)}` : ''}
                        </span>
                        <span className={styles.interfaceCardAction}>فتح لوحة الحضور ←</span>
                      </button>
                      <Link
                        className={styles.secondaryBtn}
                        style={{ textDecoration: 'none', textAlign: 'center' }}
                        to={`/admin/attendance/scanner?booking_id=${encodeURIComponent(String(b.id ?? ''))}`}
                      >
                        فتح الماسح
                      </Link>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </>
      )}

      {bookingId && (
      <div className={styles.attendanceStatsGrid}>
        <div className={styles.attendanceStatCard}>
          <div className={styles.attendanceStatLabel}>عدد الدعوات</div>
          <div className={styles.attendanceStatValue}>{stats.invited}</div>
        </div>
        <div className={styles.attendanceStatCard}>
          <div className={styles.attendanceStatLabel}>تم المسح</div>
          <div className={styles.attendanceStatValue}>{stats.scanned}</div>
        </div>
        <div className={styles.attendanceStatCard}>
          <div className={styles.attendanceStatLabel}>المرفوضين</div>
          <div className={styles.attendanceStatValue}>{stats.rejected}</div>
        </div>
      </div>
      )}

      {loading && bookingId && <p className={styles.empty}>جاري التحميل…</p>}
      {error && !loading && bookingId && (
        <p className={styles.empty} role="alert">
          {error}
        </p>
      )}

      {!loading && !error && bookingId && (
        <>
          <div className={styles.attendanceToolbar}>
            <label className={styles.field}>
              <span>بحث بـ ID الدعوة</span>
              <input
                className={styles.input}
                type="text"
                inputMode="numeric"
                value={invitationIdQuery}
                onChange={(e) => setInvitationIdQuery(e.target.value)}
                placeholder="مثال: 123"
              />
            </label>
            {!!invitationIdQuery.trim() && (
              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={() => setInvitationIdQuery('')}
              >
                مسح
              </button>
            )}
            <p className={styles.meta}>
              {`الصفحة: ${invPage} / ${invPageMeta.lastPage} · المعروض: ${displayedInvitations.length} / ${invPageMeta.total || invitations.length}`}
            </p>
          </div>

          {invPageMeta.lastPage > 1 && (
            <div className={styles.formActions}>
              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={() => setInvPage((p) => Math.max(1, p - 1))}
                disabled={invPageLoading || invPage <= 1}
              >
                السابق
              </button>
              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={() => setInvPage((p) => Math.min(invPageMeta.lastPage || 1, p + 1))}
                disabled={invPageLoading || invPage >= (invPageMeta.lastPage || 1)}
              >
                التالي
              </button>
              {invPageLoading && <span className={styles.meta}>جاري التحميل…</span>}
            </div>
          )}

          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>الاسم</th>
                  <th>الجوال</th>
                  <th>الإيميل</th>
                  <th>الحالة</th>
                  <th>عدد المسح</th>
                  <th>الحد</th>
                  <th>وقت المحاولة</th>
                </tr>
              </thead>
              <tbody>
                {invitations.length > 0 ? (
                  displayedInvitations.length === 0 ? (
                    <tr>
                      <td colSpan={8} className={styles.mutedCell}>
                        لا توجد دعوة بهذا الرقم.
                      </td>
                    </tr>
                  ) : (
                    displayedInvitations.map((inv) => {
                      const invId = inv?.id;
                      const last = invId != null ? lastAttemptByInvitationId.get(String(invId)) : null;
                      const scanned = Boolean(inv?.checked_in_at) || (Number(inv?.scan_count) || 0) > 0;
                      const statusOk = last ? Boolean(last.ok) : scanned;
                      const statusLabel = last
                        ? (last.ok ? 'مسموح' : 'مرفوض')
                        : (scanned ? 'مسموح' : 'لم يتم المسح');
                      const when = last?.created_at || inv?.checked_in_at || '—';
                      const maxScans = inv?.unlimited_scans ? '∞' : (inv?.max_scans ?? '—');
                      return (
                        <tr key={invId ?? inv?.token ?? Math.random()}>
                          <td>{invId ?? '—'}</td>
                          <td>{inv?.full_name || '—'}</td>
                          <td>{inv?.phone || '—'}</td>
                          <td>{inv?.email || '—'}</td>
                          <td>
                            {statusOk ? (
                              <span className={styles.attendanceOk}>مسموح</span>
                            ) : statusLabel === 'لم يتم المسح' ? (
                              <span className={styles.meta}>لم يتم المسح</span>
                            ) : (
                              <span className={styles.attendanceBad}>
                                مرفوض
                                {last?.message ? (
                                  <span className={styles.meta}> — {last.message}</span>
                                ) : null}
                              </span>
                            )}
                          </td>
                          <td>{inv?.scan_count ?? '—'}</td>
                          <td>{maxScans}</td>
                          <td>{fmt(when)}</td>
                        </tr>
                      );
                    })
                  )
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className={styles.mutedCell}>
                      لا توجد محاولات بعد.
                    </td>
                  </tr>
                ) : (
                  rows.map((r) => (
                    <tr key={r.id}>
                      <td>{r.crowd_invitation_id || '—'}</td>
                      <td>{r.full_name || '—'}</td>
                      <td>{r.phone || '—'}</td>
                      <td>{r.email || '—'}</td>
                      <td>
                        {r.ok ? (
                          <span className={styles.attendanceOk}>مسموح</span>
                        ) : (
                          <span className={styles.attendanceBad}>
                            مرفوض
                            {r.message ? <span className={styles.meta}> — {r.message}</span> : null}
                          </span>
                        )}
                      </td>
                      <td>{r.scan_count ?? '—'}</td>
                      <td>{r.unlimited_scans ? '∞' : r.max_scans ?? '—'}</td>
                      <td>{fmt(r.created_at)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
