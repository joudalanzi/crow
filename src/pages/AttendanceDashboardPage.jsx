import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { adminApi, normalizeCrowdListResponse } from '../utils/api';
import { useAuth } from '../context/AuthContext';
import styles from './AttendanceDashboardPage.module.css';

function fmt(dt) {
  if (!dt) return '—';
  try {
    return new Date(dt).toLocaleString('ar-SA', { dateStyle: 'short', timeStyle: 'short' });
  } catch {
    return String(dt);
  }
}

export default function AttendanceDashboardPage() {
  const { hasPermission } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const bookingId = params.get('booking_id') || '';

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [rows, setRows] = useState([]); // scan attempts (latest first)
  const [invitations, setInvitations] = useState([]); // all invited for booking
  const [stats, setStats] = useState({ total: 0, allowed: 0, rejected: 0, invited: 0, scanned: 0 });
  const [projects, setProjects] = useState([]);
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [projectsError, setProjectsError] = useState('');
  const [bookingLabel, setBookingLabel] = useState('');

  const canUse = hasPermission('attendance.scan');
  const canSeeAllProjects = hasPermission('bookings.view');

  useEffect(() => {
    if (params.get('intent') === 'survey') {
      const bid = params.get('booking_id');
      navigate(
        bid ? `/admin/survey?booking_id=${encodeURIComponent(bid)}` : '/admin/survey',
        { replace: true }
      );
    }
  }, [params, navigate]);

  useEffect(() => {
    let cancelled = false;
    if (!canUse) {
      setLoading(false);
      setError('غير مصرح — لا تملك صلاحية الحضور.');
      return;
    }
    setLoading(true);
    setError('');
    adminApi
      .attendanceAttempts(bookingId, 300)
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

  // عند اختيار مشروع: اعرض كل الدعوات (حتى قبل المسح)
  useEffect(() => {
    let cancelled = false;
    if (!canUse || !bookingId) {
      setInvitations([]);
      setStats((s) => ({ ...s, invited: 0, scanned: 0 }));
      return;
    }
    adminApi
      .crowdsList(bookingId, 1, 500)
      .then((res) => {
        if (cancelled) return;
        const list = normalizeCrowdListResponse(res);
        setInvitations(list);
        const scanned = list.filter((x) => x?.checked_in_at || (Number(x?.scan_count) || 0) > 0).length;
        setStats((s) => ({ ...s, invited: list.length, scanned }));
      })
      .catch(() => {
        if (cancelled) return;
        setInvitations([]);
        setStats((s) => ({ ...s, invited: 0, scanned: 0 }));
      });
    return () => {
      cancelled = true;
    };
  }, [bookingId, canUse]);

  useEffect(() => {
    let cancelled = false;
    if (!canUse) return;
    if (!canSeeAllProjects) {
      setProjects([]);
      setProjectsError('لا تملك صلاحية عرض كل المشاريع.');
      return;
    }
    setProjectsLoading(true);
    setProjectsError('');
    adminApi
      .bookings({ page: 1, perPage: 200 })
      .then((res) => {
        if (cancelled) return;
        const list = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
        setProjects(list);
        if (bookingId) {
          const found = list.find((b) => String(b?.id) === String(bookingId));
          const label =
            found?.name ||
            found?.title ||
            found?.customer_name ||
            found?.customerName ||
            (found?.id != null ? `مشروع #${found.id}` : '');
          setBookingLabel(label || '');
        } else {
          setBookingLabel('');
        }
      })
      .catch((e) => {
        if (cancelled) return;
        setProjects([]);
        setProjectsError(e?.data?.message || 'تعذر تحميل قائمة المشاريع.');
        setBookingLabel('');
      })
      .finally(() => {
        if (!cancelled) setProjectsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [bookingId, canUse, canSeeAllProjects]);

  const title = useMemo(() => {
    if (!bookingId) return 'لوحة الحضور';
    if (bookingLabel) return `لوحة الحضور — ${bookingLabel}`;
    return `لوحة الحضور — مشروع #${bookingId}`;
  }, [bookingId, bookingLabel]);

  const handleProjectChange = (ev) => {
    const next = ev.target.value;
    if (!next || next === 'all') {
      navigate('/admin/attendance');
      return;
    }
    navigate(`/admin/attendance?booking_id=${encodeURIComponent(String(next))}`);
  };

  return (
    <div className={styles.wrap} dir="rtl">
      <header className={styles.header}>
        <h1 className={styles.title}>{title}</h1>
        <div className={styles.actions}>
          {bookingId && (
            <Link className={styles.linkBtn} to={`/admin/attendance/scanner?booking_id=${encodeURIComponent(String(bookingId))}`}>
              فتح الماسح
            </Link>
          )}
          <Link className={styles.linkBtn} to="/admin?tab=projects">
            الرجوع للمشاريع
          </Link>
          <Link className={styles.back} to="/admin">
            ← العودة للوحة الإدارة
          </Link>
        </div>
      </header>

      {canUse && canSeeAllProjects && (
        <section className={styles.projectPickerSection} aria-label="اختيار مشروع">
          <div className={styles.projectPickerRow}>
            <div className={styles.projectPickerLabel}>المشروع</div>
            <div className={styles.projectPickerField}>
              <select
                className={styles.projectPickerSelect}
                value={bookingId ? String(bookingId) : 'all'}
                onChange={handleProjectChange}
                disabled={projectsLoading}
                aria-label="اختيار مشروع لعرض لوحة الحضور"
              >
                <option value="all">كل المشاريع</option>
                {projects.map((b) => {
                  const label =
                    b?.name ||
                    b?.title ||
                    b?.customer_name ||
                    b?.customerName ||
                    (b?.id != null ? `مشروع #${b.id}` : 'مشروع');
                  return (
                    <option key={b.id ?? label} value={String(b.id ?? '')}>
                      {label}
                    </option>
                  );
                })}
              </select>
              {projectsLoading ? (
                <span className={styles.projectPickerHint}>جاري تحميل المشاريع…</span>
              ) : projectsError ? (
                <span className={styles.projectPickerErr}>{projectsError}</span>
              ) : null}
            </div>
          </div>
        </section>
      )}

      {!bookingId && (
        <section className={styles.projectsSection} aria-label="قائمة المشاريع">
          <div className={styles.projectsHeaderRow}>
            <h2 className={styles.projectsTitle}>كل المشاريع</h2>
            <p className={styles.projectsHint}>اختر مشروعاً لعرض محاولات الحضور الخاصة به.</p>
          </div>
          {projectsLoading && <p className={styles.muted}>جاري تحميل المشاريع…</p>}
          {projectsError && !projectsLoading && (
            <p className={styles.err} role="alert">
              {projectsError}
            </p>
          )}
          {!projectsLoading && !projectsError && (
            <div className={styles.projectsGrid}>
              {projects.length === 0 ? (
                <div className={styles.projectEmpty}>لا توجد مشاريع.</div>
              ) : (
                projects.map((b) => {
                  const label =
                    b?.name ||
                    b?.title ||
                    b?.customer_name ||
                    b?.customerName ||
                    (b?.id != null ? `مشروع #${b.id}` : 'مشروع');
                  const sub =
                    b?.date ||
                    b?.event_date ||
                    b?.start_date ||
                    b?.created_at ||
                    '';
                  return (
                    <div key={b.id ?? label} className={styles.projectCard}>
                      <Link
                        className={styles.projectMainLink}
                        to={`/admin/attendance?booking_id=${encodeURIComponent(String(b.id ?? ''))}`}
                        title="فتح لوحة الحضور لهذا المشروع"
                      >
                        <div className={styles.projectName}>{label}</div>
                        <div className={styles.projectMeta}>
                          <span>#{b.id ?? '—'}</span>
                          {sub ? <span className={styles.projectDot}>•</span> : null}
                          {sub ? <span className={styles.projectSub}>{String(sub)}</span> : null}
                        </div>
                      </Link>
                      <div className={styles.projectActionsRow}>
                        <Link
                          className={styles.projectScanBtn}
                          to={`/admin/attendance/scanner?booking_id=${encodeURIComponent(String(b.id ?? ''))}`}
                          title="فتح الماسح لهذا المشروع"
                        >
                          فتح الماسح
                        </Link>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </section>
      )}

      <div className={styles.cards}>
        <div className={styles.card}>
          <div className={styles.k}>عدد الدعوات</div>
          <div className={styles.v}>{stats.invited}</div>
        </div>
        <div className={styles.card}>
          <div className={styles.k}>تم المسح</div>
          <div className={styles.v}>{stats.scanned}</div>
        </div>
        <div className={styles.card}>
          <div className={styles.k}>المرفوضين</div>
          <div className={styles.v}>{stats.rejected}</div>
        </div>
      </div>

      {loading && <p className={styles.muted}>جاري التحميل…</p>}
      {error && !loading && (
        <p className={styles.err} role="alert">
          {error}
        </p>
      )}

      {!loading && !error && (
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
              {bookingId && invitations.length > 0 ? (
                invitations.map((inv) => {
                  const invId = inv?.id;
                  const last = (rows || []).find((r) => String(r?.crowd_invitation_id) === String(invId));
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
                          <span className={styles.ok}>مسموح</span>
                        ) : statusLabel === 'لم يتم المسح' ? (
                          <span className={styles.muted}>لم يتم المسح</span>
                        ) : (
                          <span className={styles.bad}>
                            مرفوض
                            {last?.message ? <span className={styles.reason}> — {last.message}</span> : null}
                          </span>
                        )}
                      </td>
                      <td>{inv?.scan_count ?? '—'}</td>
                      <td>{maxScans}</td>
                      <td>{fmt(when)}</td>
                    </tr>
                  );
                })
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
                        <span className={styles.ok}>مسموح</span>
                      ) : (
                        <span className={styles.bad}>
                          مرفوض
                          {r.message ? <span className={styles.reason}> — {r.message}</span> : null}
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
      )}
    </div>
  );
}
