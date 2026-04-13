import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { adminApi, getToken } from '../utils/api';
import styles from './NotificationReportPage.module.css';

export default function NotificationReportPage() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const attendanceUrl =
    import.meta.env.VITE_ATTENDANCE_DASHBOARD_URL || 'http://127.0.0.1:8010/dashboard';

  useEffect(() => {
    if (!getToken()) {
      setError('يجب تسجيل الدخول.');
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError('');
    adminApi
      .notificationsReport(page, 50)
      .then((res) => {
        if (cancelled) return;
        const data = Array.isArray(res?.data) ? res.data : [];
        setRows(data);
        setLastPage(res?.last_page ?? 1);
      })
      .catch((err) => {
        if (cancelled) return;
        const msg =
          err?.data?.message ||
          (err?.status === 403
            ? 'هذه الصفحة للمديرين الذين يرون كل سجل النظام.'
            : 'تعذّر التحميل.');
        setError(msg);
        setRows([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [page]);

  return (
    <div className={styles.wrap} dir="rtl">
      <header className={styles.header}>
        <h1 className={styles.title}>سجل تفاعل الإشعارات</h1>
        <p className={styles.hint}>
          يعرض صفوف التخزين لكل مستخدم (قراءة / إخفاء). يزداد السجل عند تفاعل المستخدمين مع الإشعارات.
        </p>
        <div className={styles.actions}>
          <Link to="/admin" className={styles.back}>
            ← العودة للوحة الإدارة
          </Link>
          <a
            className={styles.attendanceBtn}
            href={attendanceUrl}
            target="_blank"
            rel="noreferrer"
          >
            لوحة الحضور
          </a>
        </div>
      </header>

      {loading && <p className={styles.muted}>جاري التحميل…</p>}
      {error && !loading && (
        <p className={styles.err} role="alert">
          {error}
        </p>
      )}

      {!loading && !error && rows.length === 0 && (
        <p className={styles.muted}>لا توجد صفوف بعد — أو لم يتفاعل أحد مع الإشعارات بعد.</p>
      )}

      {!loading && rows.length > 0 && (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>اسم المستخدم</th>
                <th>الرسالة</th>
                <th>وقت الحدث</th>
                <th>مقروء</th>
                <th>وقت القراءة</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={`${r.activity_id}-${r.employee_id ?? ''}`}>
                  <td>{r.user_name}</td>
                  <td className={styles.msgCell}>{r.message}</td>
                  <td>
                    {r.created_at
                      ? new Date(r.created_at).toLocaleString('ar-SA', {
                          dateStyle: 'short',
                          timeStyle: 'short',
                        })
                      : '—'}
                  </td>
                  <td>{r.is_read ? 'نعم' : 'لا'}</td>
                  <td>
                    {r.read_at
                      ? new Date(r.read_at).toLocaleString('ar-SA', {
                          dateStyle: 'short',
                          timeStyle: 'short',
                        })
                      : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!loading && lastPage > 1 && (
        <div className={styles.pager}>
          <button
            type="button"
            className={styles.pageBtn}
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            السابق
          </button>
          <span className={styles.muted}>
            صفحة {page} من {lastPage}
          </span>
          <button
            type="button"
            className={styles.pageBtn}
            disabled={page >= lastPage}
            onClick={() => setPage((p) => p + 1)}
          >
            التالي
          </button>
        </div>
      )}
    </div>
  );
}
