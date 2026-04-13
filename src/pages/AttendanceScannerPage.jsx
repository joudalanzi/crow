import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import styles from './AttendanceScannerPage.module.css';
import { adminApi } from '../utils/api';
import { useAuth } from '../context/AuthContext';

function loadHtml5Qrcode() {
  if (window.Html5Qrcode) return Promise.resolve(window.Html5Qrcode);
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js';
    s.onload = () => resolve(window.Html5Qrcode);
    s.onerror = () => reject(new Error('failed_to_load_html5_qrcode'));
    document.head.appendChild(s);
  });
}

function parseTokenOrId(text) {
  const s = String(text || '').trim();
  if (!s) return { kind: 'none' };
  if (/^\d+$/.test(s)) return { kind: 'guest_id', value: Number(s) };
  const m = s.match(/\/scan\/(\d+)\b/);
  if (m) return { kind: 'guest_id', value: Number(m[1]) };
  return { kind: 'token', value: s };
}

export default function AttendanceScannerPage() {
  const { hasPermission } = useAuth();
  const [params] = useSearchParams();
  const bookingId = params.get('booking_id') || '';

  const canUse = hasPermission('attendance.scan');
  const readerId = useMemo(() => `qr-reader-${Math.random().toString(16).slice(2)}`, []);
  const qrRef = useRef(null);

  const [ready, setReady] = useState(false);
  const [locked, setLocked] = useState(false);
  const [result, setResult] = useState(null);

  useEffect(() => {
    let cancelled = false;
    if (!canUse) return;
    (async () => {
      await loadHtml5Qrcode();
      if (cancelled) return;
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [canUse]);

  useEffect(() => {
    if (!ready || !canUse) return;
    const Html5Qrcode = window.Html5Qrcode;
    const qr = new Html5Qrcode(readerId);
    qrRef.current = qr;

    const onSuccess = async (decodedText) => {
      if (locked) return;
      setLocked(true);
      try {
        await qr.pause(true);
      } catch {}

      const parsed = parseTokenOrId(decodedText);
      if (parsed.kind !== 'token') {
        setResult({ color: 'red', title: 'QR غير صالح', details: String(decodedText || '') });
        return;
      }

      try {
        const res = await adminApi.scanInvitationAdmin(parsed.value);
        if (res?.ok) {
          const inv = res.invitation || {};
          setResult({
            color: 'green',
            title: 'مسموح',
            details: {
              name: inv.full_name,
              phone: inv.phone,
              email: inv.email,
              remaining: res.remaining_scans,
              scan_count: inv.scan_count,
              checked_in_at: inv.checked_in_at,
            },
          });
        } else {
          setResult({ color: 'red', title: 'تعذر التحقق', details: res });
        }
      } catch (e) {
        const status = e?.status;
        const data = e?.data || {};
        if (status === 404) {
          setResult({ color: 'red', title: 'غير موجود', details: data?.message || 'الباركود غير صحيح' });
        } else if (status === 410) {
          setResult({ color: 'yellow', title: 'انتهت الصلاحية', details: data?.message || 'انتهت صلاحية الباركود' });
        } else if (status === 409) {
          setResult({ color: 'yellow', title: 'وصل الحد', details: data?.message || 'تم رفض الدخول: وصل الحد' });
        } else if (status === 403) {
          setResult({ color: 'red', title: 'غير مصرح', details: data?.message || 'لا تملك الصلاحية' });
        } else {
          setResult({ color: 'red', title: 'خطأ', details: data?.message || 'تعذر التحقق' });
        }
      }

      setTimeout(async () => {
        setLocked(false);
        setResult(null);
        try {
          await qr.resume();
        } catch {
          try {
            await qr.start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 260, height: 260 } }, onSuccess);
          } catch {}
        }
      }, 3000);
    };

    qr
      .start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 260, height: 260 } }, onSuccess)
      .catch(() => {});

    return () => {
      try { qr.stop(); } catch {}
      try { qr.clear(); } catch {}
      qrRef.current = null;
    };
  }, [ready, canUse, readerId, locked]);

  if (!canUse) {
    return (
      <div className={styles.wrap} dir="rtl">
        <p className={styles.err}>غير مصرح — لا تملك صلاحية الحضور.</p>
        <Link to="/admin" className={styles.back}>← العودة للوحة الإدارة</Link>
      </div>
    );
  }

  return (
    <div className={styles.wrap} dir="rtl">
      <header className={styles.header}>
        <h1 className={styles.title}>
          ماسح QR (الحضور){bookingId ? ` — مشروع #${bookingId}` : ''}
        </h1>
        <div className={styles.actions}>
          <Link className={styles.linkBtn} to={`/admin/attendance${bookingId ? `?booking_id=${bookingId}` : ''}`}>
            لوحة الحضور
          </Link>
          <Link className={styles.back} to="/admin">
            ← العودة للوحة الإدارة
          </Link>
        </div>
      </header>

      <div className={styles.card}>
        <div className={styles.reader} id={readerId} />
        {result && (
          <div className={`${styles.result} ${styles[result.color] || ''}`}>
            <div className={styles.resultTitle}>{result.title}</div>
            {typeof result.details === 'string' ? (
              <div className={styles.small}>{result.details}</div>
            ) : (
              <div className={styles.grid}>
                <div><b>الاسم:</b> {result.details?.name || '—'}</div>
                <div><b>الجوال:</b> {result.details?.phone || '—'}</div>
                <div><b>الإيميل:</b> {result.details?.email || '—'}</div>
                <div><b>المتبقي:</b> {result.details?.remaining == null ? '∞' : String(result.details.remaining)}</div>
                <div><b>عدد المسح:</b> {result.details?.scan_count ?? '—'}</div>
                <div><b>وقت الدخول:</b> {result.details?.checked_in_at ?? '—'}</div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

