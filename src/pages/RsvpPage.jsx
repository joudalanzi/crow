import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { adminApi } from '../utils/api';
import styles from './RsvpPage.module.css';

export default function RsvpPage() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const auto = (params.get('auto') || '').trim() === '1';
  const autoStatus = String(params.get('status') || 'confirmed').trim() || 'confirmed';

  const [loading, setLoading] = useState(false);
  const [pageLoading, setPageLoading] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [currentStatus, setCurrentStatus] = useState('');
  const [rsvpCfg, setRsvpCfg] = useState({
    enabled: true,
    message: '',
    options: [
      { key: 'confirmed', label: 'سأحضر' },
      { key: 'declined', label: 'لن أتمكن من الحضور' },
    ],
  });

  useEffect(() => {
    setMsg('');
    setErr('');
    setCurrentStatus('');
  }, [token]);

  useEffect(() => {
    let cancelled = false;
    if (!token) return;
    setPageLoading(true);
    setErr('');
    adminApi
      .rsvpInfo(token)
      .then((res) => {
        if (cancelled) return;
        const cfg = res?.rsvp || {};
        setCurrentStatus(String(res?.invitation?.rsvp_status || '').trim());
        const optsRaw = Array.isArray(cfg?.options) ? cfg.options : [];
        const opts = optsRaw
          .map((x) => ({
            key: String(x?.key || '').trim(),
            label: String(x?.label || '').trim(),
          }))
          .filter((x) => x.key && x.label);
        const fallback = [
          { key: 'confirmed', label: 'سأحضر' },
          { key: 'declined', label: 'لن أتمكن من الحضور' },
        ];
        setRsvpCfg({
          enabled: cfg?.enabled !== false,
          message: cfg?.message || '',
          options: opts.length ? opts : fallback,
        });
      })
      .catch((e) => {
        if (cancelled) return;
        setErr(e?.data?.message || 'تعذر فتح رابط RSVP.');
      })
      .finally(() => {
        if (!cancelled) setPageLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  useEffect(() => {
    if (!token || pageLoading || loading) return;
    if (!auto) return;
    // one-click via email buttons
    send(autoStatus);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto, token, pageLoading]);

  const send = async (status) => {
    if (!token) return;
    setLoading(true);
    setMsg('');
    setErr('');
    try {
      await adminApi.rsvpRespond(token, status);
      setCurrentStatus(status);
      setMsg(status === 'declined'
        ? 'تم تسجيل ردك: غير مؤكد.'
        : 'شكراً على التأكيد. تم تسجيل حضورك بنجاح.'
      );
    } catch (e) {
      setErr(e?.data?.message || 'تعذر تسجيل الرد. حاول لاحقاً.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.wrap} dir="rtl">
      <div className={styles.card}>
        <h1 className={styles.title}>تأكيد الحضور</h1>
        {!token && <p className={styles.err}>الرابط غير مكتمل.</p>}
        {!!token && pageLoading && <p className={styles.hint}>جاري التحميل…</p>}
        {!!token && !pageLoading && !auto && rsvpCfg?.message && (
          <p className={styles.hint}>{rsvpCfg.message}</p>
        )}
        {!!token && !pageLoading && auto && loading && (
          <p className={styles.hint}>جاري تأكيد حضورك…</p>
        )}
        {!!token && !pageLoading && !!token && (
          <>
            <div className={styles.hint} style={{ marginTop: 0 }}>
              {currentStatus
                ? `حالتك الحالية: ${String(currentStatus).toLowerCase() === 'declined' ? 'غير مؤكد' : 'مؤكد'}`
                : 'حالتك الحالية: ما رد'}
            </div>
            <div className={styles.actions}>
              <button type="button" className={styles.btnPrimary} disabled={loading} onClick={() => send('confirmed')}>
                مؤكد
              </button>
              <button type="button" className={styles.btnSecondary} disabled={loading} onClick={() => send('declined')}>
                غير مؤكد
              </button>
            </div>
          </>
        )}
        {msg && <div className={styles.ok}>{msg}</div>}
        {err && <div className={styles.err}>{err}</div>}
      </div>
    </div>
  );
}

