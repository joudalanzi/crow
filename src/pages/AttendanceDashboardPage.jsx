import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { adminApi } from '../utils/api';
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
  const bookingId = params.get('booking_id') || '';

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [rows, setRows] = useState([]);
  const [stats, setStats] = useState({ total: 0, allowed: 0, rejected: 0 });

  const canUse = hasPermission('attendance.scan');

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
        setStats({
          total: Number(res?.total) || 0,
          allowed: Number(res?.allowed) || 0,
          rejected: Number(res?.rejected) || 0,
        });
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

  const title = useMemo(() => (bookingId ? `لوحة الحضور — مشروع #${bookingId}` : 'لوحة الحضور'), [bookingId]);

  return (
    <div className={styles.wrap} dir="rtl">
      <header className={styles.header}>
        <h1 className={styles.title}>{title}</h1>
        <div className={styles.actions}>
          <Link className={styles.linkBtn} to={`/admin/attendance/scanner${bookingId ? `?booking_id=${bookingId}` : ''}`}>
            فتح الماسح
          </Link>
          <Link className={styles.back} to="/admin">
            ← العودة للوحة الإدارة
          </Link>
        </div>
      </header>

      <div className={styles.cards}>
        <div className={styles.card}>
          <div className={styles.k}>عدد المحاولات</div>
          <div className={styles.v}>{stats.total}</div>
        </div>
        <div className={styles.card}>
          <div className={styles.k}>المسموحين</div>
          <div className={styles.v}>{stats.allowed}</div>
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
              {rows.length === 0 ? (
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

