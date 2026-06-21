import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import styles from './AttendanceScannerPage.module.css';
import { adminApi } from '../utils/api';
import { useAuth } from '../context/AuthContext';

const FRAME_STORAGE_KEY = 'attendance_scanner_frame_v1';

function clampNum(n, min, max) {
  const x = Number(n);
  if (Number.isNaN(x)) return min;
  return Math.max(min, Math.min(max, x));
}

function loadFramePrefs() {
  try {
    const raw = localStorage.getItem(FRAME_STORAGE_KEY);
    if (!raw) return null;
    const j = JSON.parse(raw);
    if (!j || typeof j !== 'object') return null;
    return {
      size: clampNum(j.size, 180, 360),
    };
  } catch {
    return null;
  }
}

function saveFramePrefs(prefs) {
  try {
    localStorage.setItem(FRAME_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}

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
  const [showFrameControls, setShowFrameControls] = useState(false);
  const [framePrefs, setFramePrefs] = useState(() => loadFramePrefs() || ({
    size: 260,
  }));
  const latestQrboxSizeRef = useRef(framePrefs.size);
  const onSuccessRef = useRef(null);

  useEffect(() => {
    latestQrboxSizeRef.current = framePrefs.size;
  }, [framePrefs.size]);

  useEffect(() => {
    saveFramePrefs(framePrefs);
  }, [framePrefs]);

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

    let disposed = false;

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
        const res = await adminApi.scanInvitationAdmin(parsed.value, bookingId);
        if (res?.ok) {
          const inv = res.invitation || {};
          const code = String(res?.code || '');
          setResult({
            color: code === 'ALREADY_CHECKED_IN' ? 'yellow' : 'green',
            title: code === 'ALREADY_CHECKED_IN' ? 'تم تسجيله مسبقاً' : 'مسموح',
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
            await qr.start(
              { facingMode: 'environment' },
              { fps: 10, qrbox: { width: latestQrboxSizeRef.current, height: latestQrboxSizeRef.current } },
              onSuccess
            );
          } catch {}
        }
      }, 10000);
    };
    onSuccessRef.current = onSuccess;

    qr
      .start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: latestQrboxSizeRef.current, height: latestQrboxSizeRef.current } },
        onSuccess
      )
      .catch(() => {});

    return () => {
      disposed = true;
      (async () => {
        try { await qr.stop(); } catch {}
        try { await qr.clear(); } catch {}
      })();
      qrRef.current = null;
      onSuccessRef.current = null;
    };
  }, [ready, canUse, readerId, locked]);

  // عند تغيير حجم الإطار: أعد تشغيل الماسح بطريقة آمنة (تجنب removeChild errors)
  useEffect(() => {
    if (!ready || !canUse) return;
    const qr = qrRef.current;
    const onSuccess = onSuccessRef.current;
    if (!onSuccess) return;
    if (!qr) return;
    let cancelled = false;
    (async () => {
      try {
        // قد يكون في وضع pause/resume أثناء عرض نتيجة، لذلك نلف كل شيء بتجارب آمنة
        await qr.stop();
      } catch {}
      if (cancelled) return;
      try {
        await qr.clear();
      } catch {}
      if (cancelled) return;
      try {
        await qr.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: latestQrboxSizeRef.current, height: latestQrboxSizeRef.current } },
          onSuccess
        );
      } catch {}
    })();
    return () => {
      cancelled = true;
    };
  }, [framePrefs.size, ready, canUse, locked]);

  if (!canUse) {
    return (
      <div className={styles.page}>
      <div className={styles.wrap} dir="rtl">
        <p className={styles.err}>غير مصرح — لا تملك صلاحية الحضور.</p>
        <Link to="/admin" className={styles.back}>← العودة للوحة الإدارة</Link>
      </div>
      </div>
    );
  }

  return (
    <div className={styles.page}>
    <div
      className={styles.wrap}
      dir="rtl"
      style={{
        '--scan-frame-color': '#ffffff',
        '--scan-frame-width': '6px',
        '--scan-frame-opacity': '0.9',
        '--scan-frame-radius': '14px',
        '--scan-frame-size': `${framePrefs.size}px`,
        '--scan-frame-corner': `${Math.max(28, Math.min(70, Math.round(framePrefs.size * 0.18)))}px`,
      }}
    >
      <header className={styles.header}>
        <h1 className={styles.title}>
          ماسح QR (الحضور){bookingId ? ` — مشروع #${bookingId}` : ''}
        </h1>
        <div className={styles.actions}>
          <Link
            className={styles.linkBtn}
            to={
              bookingId
                ? `/admin?tab=attendance&booking_id=${encodeURIComponent(String(bookingId))}`
                : '/admin?tab=attendance'
            }
          >
            لوحة الحضور
          </Link>
          <button
            type="button"
            className={styles.linkBtn}
            onClick={() => setShowFrameControls((s) => !s)}
            aria-expanded={showFrameControls}
          >
            إعدادات الإطار
          </button>
          <Link className={styles.back} to="/admin">
            ← العودة للوحة الإدارة
          </Link>
        </div>
      </header>

      {showFrameControls && (
        <section className={styles.frameControls} aria-label="إعدادات إطار القراءة">
          <div className={styles.frameRow}>
            <label className={styles.frameLabel}>
              <span>الحجم</span>
              <input
                className={styles.frameRange}
                type="range"
                min={180}
                max={360}
                step={10}
                value={framePrefs.size}
                onChange={(e) => setFramePrefs((p) => ({ ...p, size: clampNum(e.target.value, 180, 360) }))}
              />
              <span className={styles.frameValue}>{framePrefs.size}px</span>
            </label>
          </div>
        </section>
      )}

      <div className={styles.card}>
        <div className={styles.readerWrap}>
          <div className={styles.reader} id={readerId} />
          <div className={styles.frameOverlay} aria-hidden="true" />
        </div>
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
    </div>
  );
}

