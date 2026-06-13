import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { adminApi } from '../utils/api';
import styles from './GoogleCalendarConnect.module.css';

const GOOGLE_CALENDAR_URL = 'https://calendar.google.com/calendar/u/0/r';
const OAUTH_POPUP = 'google_calendar_oauth';
const OAUTH_MSG = 'google-calendar-oauth';

function getErrMsg(err, fallback) {
  return err?.data?.message || err?.response?.data?.message || fallback;
}

function isValidGoogleAuthUrl(url) {
  return typeof url === 'string' && /^https:\/\/accounts\.google\.com\//i.test(url.trim());
}

function mapOAuthError(code) {
  const c = String(code || '').toLowerCase();
  if (c === 'access_denied') {
    return 'تم إلغاء الربط من Google. إذا التطبيق في وضع Testing، تأكد أن إيميلك مضاف في Google Cloud → Test users.';
  }
  if (c === 'missing_code_or_user') {
    return 'انتهت الجلسة أثناء العودة من Google. سجّل دخولك ثم أعد المحاولة.';
  }
  if (c.includes('redirect_uri_mismatch')) {
    return 'رابط callback غير مطابق في Google Cloud Console — راجع GOOGLE_REDIRECT_URI على السيرفر.';
  }
  return decodeURIComponent(String(code || 'خطأ غير معروف'));
}

export default function GoogleCalendarConnect({ isSuperAdmin = false, onConnectedChange }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const popupPollRef = useRef(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [backendMissing, setBackendMissing] = useState(false);
  const [status, setStatus] = useState({
    connected: false,
    google_email: '',
    last_synced_at: null,
    synced_count: 0,
  });
  const [msg, setMsg] = useState('');

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setBackendMissing(false);
    try {
      const res = await adminApi.googleCalendarStatus();
      const next = {
        connected: Boolean(res?.connected),
        google_email: res?.google_email || '',
        last_synced_at: res?.last_synced_at || null,
        synced_count: Number(res?.synced_count) || 0,
      };
      setStatus(next);
      onConnectedChange?.(next.connected);
      setMsg('');
    } catch (err) {
      if (err?.status === 404) {
        setBackendMissing(true);
      } else if (err?.status !== 401) {
        setMsg(getErrMsg(err, 'تعذّر جلب حالة الربط.'));
      }
    } finally {
      setLoading(false);
    }
  }, [onConnectedChange]);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    const google = searchParams.get('google');
    if (!google) return;
    if (google === 'connected') {
      setMsg('✓ تم ربط Google Calendar بنجاح.');
      loadStatus();
    } else if (google === 'error') {
      setMsg('فشل ربط Google Calendar. راجع التنبيهات أدناه ثم أعد المحاولة.');
    }
    const next = new URLSearchParams(searchParams);
    next.delete('google');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams, loadStatus]);

  useEffect(() => {
    return () => {
      if (popupPollRef.current) clearInterval(popupPollRef.current);
    };
  }, []);

  const finishConnect = useCallback(
    (ok, errorText) => {
      setBusy('');
      if (ok) {
        setMsg('✓ تم ربط Google Calendar بنجاح.');
        loadStatus();
      } else if (errorText) {
        setMsg(`فشل الربط: ${errorText}`);
      }
    },
    [loadStatus]
  );

  const startOAuth = async (mode = 'redirect') => {
    setBusy('connect');
    setMsg('');
    try {
      const res = await adminApi.googleCalendarConnect();
      const url = res?.url || res?.auth_url;
      if (!isValidGoogleAuthUrl(url)) {
        setMsg('لم يرجع السيرفر رابط Google صالحاً. تحقق من GOOGLE_CLIENT_ID و GOOGLE_REDIRECT_URI على الباكند.');
        setBusy('');
        return;
      }

      if (mode === 'popup') {
        const popup = window.open(url, OAUTH_POPUP, 'width=520,height=680,scrollbars=yes');
        if (!popup) {
          setMsg('تعذّر فتح النافذة — اسمح بالنوافذ المنبثقة من المتصفح ثم أعد المحاولة.');
          setBusy('');
          return;
        }

        const onMessage = (event) => {
          if (event.origin !== window.location.origin) return;
          if (event.data?.type !== OAUTH_MSG) return;
          window.removeEventListener('message', onMessage);
          if (popupPollRef.current) {
            clearInterval(popupPollRef.current);
            popupPollRef.current = null;
          }
          finishConnect(Boolean(event.data.ok), event.data.error || null);
        };
        window.addEventListener('message', onMessage);

        popupPollRef.current = setInterval(() => {
          if (!popup.closed) return;
          if (popupPollRef.current) {
            clearInterval(popupPollRef.current);
            popupPollRef.current = null;
          }
          window.removeEventListener('message', onMessage);
          setBusy('');
          loadStatus();
        }, 400);
        return;
      }

      window.location.assign(url);
    } catch (err) {
      setMsg(getErrMsg(err, 'فشل بدء ربط Google Calendar.'));
      setBusy('');
    }
  };

  const handleSync = async () => {
    setBusy('sync');
    setMsg('');
    try {
      const res = await adminApi.googleCalendarSync();
      const count = res?.synced ?? res?.synced_count ?? res?.count;
      setMsg(
        typeof count === 'number'
          ? `✓ تمت مزامنة ${count} مشروع/مشاريع إلى Google Calendar.`
          : '✓ تمت المزامنة بنجاح.'
      );
      await loadStatus();
    } catch (err) {
      setMsg(getErrMsg(err, 'فشلت المزامنة.'));
    } finally {
      setBusy('');
    }
  };

  const handleDisconnect = async () => {
    if (!window.confirm('فصل Google Calendar؟ لن تُحدَّث الأحداث تلقائياً.')) return;
    setBusy('disconnect');
    setMsg('');
    try {
      await adminApi.googleCalendarDisconnect();
      setMsg('✓ تم فصل Google Calendar.');
      await loadStatus();
    } catch (err) {
      setMsg(getErrMsg(err, 'فشل فصل الحساب.'));
    } finally {
      setBusy('');
    }
  };

  const openGoogle = () => {
    window.open(GOOGLE_CALENDAR_URL, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className={styles.card}>
      <div className={styles.header}>
        <div className={styles.icon} aria-hidden>
          <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.5">
            <rect x="3" y="4" width="18" height="18" rx="2" />
            <path d="M16 2v4M8 2v4M3 10h18" />
          </svg>
        </div>
        <div>
          <h3 className={styles.title}>Google Calendar</h3>
          <p className={styles.desc}>
            {isSuperAdmin
              ? 'مزامنة كل المشاريع إلى تقويم Google الخاص بك.'
              : 'مزامنة مشاريعك المعيّنة فقط إلى تقويم Google.'}
          </p>
        </div>
      </div>

      {loading ? (
        <p className={styles.muted}>جاري التحقق من حالة الربط…</p>
      ) : backendMissing ? (
        <p className={styles.warn}>
          مسارات Google Calendar غير مفعّلة على السيرفر بعد. انسخ ملفات{' '}
          <code>backend/google-calendar-sync</code> إلى مشروع Laravel ثم أعد النشر.
        </p>
      ) : status.connected ? (
        <div className={styles.connectedBox}>
          <p className={styles.connectedLine}>
            <span className={styles.badgeOk}>متصل</span>
            {status.google_email ? ` — ${status.google_email}` : ''}
          </p>
          {status.last_synced_at ? (
            <p className={styles.muted}>
              آخر مزامنة: {new Date(status.last_synced_at).toLocaleString('ar-SA')}
              {status.synced_count ? ` (${status.synced_count} حدث)` : ''}
            </p>
          ) : (
            <p className={styles.muted}>لم تُجرَ مزامنة بعد — اضغط «مزامنة الآن».</p>
          )}
        </div>
      ) : (
        <p className={styles.muted}>
          اربط حساب Google مرة واحدة، ثم تُزامَن المشاريع تلقائياً عند الإضافة أو التعديل.
        </p>
      )}

      {!loading && !backendMissing && !status.connected && (
        <div className={styles.helpBox}>
          <p className={styles.helpTitle}>إذا ظهرت صفحة فارغة أو خطأ اتصال بـ Google:</p>
          <ul className={styles.helpList}>
            <li>جرّب شبكة أخرى أو VPN (بعض الشبكات تحجب accounts.google.com).</li>
            <li>عطّل مانع الإعلانات/الحماية مؤقتاً على الموقع.</li>
            <li>في Google Cloud → OAuth → Test users: أضف إيميل Gmail الذي تربطه (وضع Testing).</li>
            <li>استخدم «فتح في نافذة جديدة» إذا التوجيه الكامل لا يعمل.</li>
          </ul>
        </div>
      )}

      {msg ? (
        <p className={msg.startsWith('✓') ? styles.success : styles.error}>{msg}</p>
      ) : null}

      {!loading && !backendMissing && (
        <div className={styles.actions}>
          {!status.connected ? (
            <>
              <button
                type="button"
                className={styles.primaryBtn}
                disabled={!!busy}
                onClick={() => startOAuth('redirect')}
              >
                {busy === 'connect' ? 'جاري التوجيه…' : 'ربط Google Calendar'}
              </button>
              <button
                type="button"
                className={styles.secondaryBtn}
                disabled={!!busy}
                onClick={() => startOAuth('popup')}
              >
                فتح في نافذة جديدة
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className={styles.primaryBtn}
                disabled={!!busy}
                onClick={handleSync}
              >
                {busy === 'sync' ? 'جاري المزامنة…' : 'مزامنة الآن'}
              </button>
              <button type="button" className={styles.secondaryBtn} disabled={!!busy} onClick={openGoogle}>
                فتح Google Calendar ↗
              </button>
              <button
                type="button"
                className={styles.ghostBtn}
                disabled={!!busy}
                onClick={handleDisconnect}
              >
                فصل الحساب
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export { mapOAuthError, OAUTH_MSG };
