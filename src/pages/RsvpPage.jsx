import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { adminApi } from '../utils/api';
import styles from './RsvpPage.module.css';

const DEFAULT_OPTIONS = [
  { key: 'confirmed', label: 'سأحضر' },
  { key: 'declined', label: 'لن أتمكن من الحضور' },
];

/** idle | loading | submitting | form | success | error */
function pickPhase({ token, pageLoading, submitting, err, msg, ready }) {
  if (!token) return 'error';
  if (err && !ready) return 'error';
  if (pageLoading) return 'loading';
  if (submitting) return 'submitting';
  if (msg) return 'success';
  if (ready) return 'form';
  return 'loading';
}

function loadQrcodeJs() {
  if (typeof window === 'undefined') return Promise.reject(new Error('no_window'));
  if (window.QRCode) return Promise.resolve(window.QRCode);
  return new Promise((resolve, reject) => {
    const existing = document.querySelector('script[data-rsvp-qrcode]');
    if (existing) {
      existing.addEventListener('load', () => resolve(window.QRCode));
      existing.addEventListener('error', () => reject(new Error('failed_to_load_qrcode')));
      return;
    }
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/qrcodejs@1.0.0/qrcode.min.js';
    s.async = true;
    s.dataset.rsvpQrcode = '1';
    s.onload = () => resolve(window.QRCode);
    s.onerror = () => reject(new Error('failed_to_load_qrcode'));
    document.head.appendChild(s);
  });
}

function AttendanceQr({ token }) {
  const ref = useRef(null);

  useEffect(() => {
    if (!token || !ref.current) return undefined;
    let cancelled = false;
    const host = ref.current;
    host.innerHTML = '';

    loadQrcodeJs()
      .then((QRCode) => {
        if (cancelled || !host) return;
        new QRCode(host, {
          text: token,
          width: 168,
          height: 168,
          correctLevel: QRCode.CorrectLevel.M,
        });
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [token]);

  return (
    <div className={styles.qrBlock}>
      <p className={styles.qrBlockTitle}>رمز QR للدخول</p>
      <div className={styles.qrBox}>
        <div ref={ref} className={styles.qrEl} aria-label="رمز QR للدخول" />
      </div>
      <p className={styles.qrBlockHint}>
        <strong>يُرجى إبراز هذا الرمز</strong> عند الدخول للفعالية.
      </p>
    </div>
  );
}

export default function RsvpPage() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const auto = (params.get('auto') || '').trim() === '1';
  const autoStatus = String(params.get('status') || 'confirmed').trim() || 'confirmed';

  const autoStarted = useRef(false);
  const [ready, setReady] = useState(false);
  const [pageLoading, setPageLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [guestName, setGuestName] = useState('');
  const [currentStatus, setCurrentStatus] = useState('');
  const [rsvpCfg, setRsvpCfg] = useState({
    enabled: true,
    message: '',
    options: DEFAULT_OPTIONS,
  });

  const options = useMemo(
    () => (Array.isArray(rsvpCfg?.options) && rsvpCfg.options.length ? rsvpCfg.options : DEFAULT_OPTIONS),
    [rsvpCfg?.options],
  );

  const yesOption = options[0] || DEFAULT_OPTIONS[0];
  const noOption = options[1] || DEFAULT_OPTIONS[1];

  const statusLabel = useCallback((statusKey, opts = options) => {
    const s = String(statusKey || '').trim().toLowerCase();
    if (!s) return 'لم يرد بعد';
    const found = opts.find((o) => String(o.key).toLowerCase() === s);
    if (found?.label) return found.label;
    if (s === 'confirmed') return 'سأحضر';
    if (s === 'declined') return 'لن أتمكن من الحضور';
    return s;
  }, [options]);

  const statusTone = (statusKey) => {
    const s = String(statusKey || '').trim().toLowerCase();
    if (!s) return styles.statusPending;
    if (s === String(yesOption.key).toLowerCase() || s === 'confirmed') return styles.statusYes;
    if (s === String(noOption.key).toLowerCase() || s === 'declined') return styles.statusNo;
    return styles.statusPending;
  };

  const applyInfo = useCallback((res) => {
    const cfg = res?.rsvp || {};
    setGuestName(String(res?.invitation?.full_name || '').trim());
    setCurrentStatus(String(res?.invitation?.rsvp_status || '').trim());
    const optsRaw = Array.isArray(cfg?.options) ? cfg.options : [];
    const opts = optsRaw
      .map((x) => ({
        key: String(x?.key || '').trim(),
        label: String(x?.label || '').trim(),
      }))
      .filter((x) => x.key && x.label);
    setRsvpCfg({
      enabled: cfg?.enabled !== false,
      message: cfg?.message || '',
      options: opts.length ? opts : DEFAULT_OPTIONS,
    });
    return opts.length ? opts : DEFAULT_OPTIONS;
  }, []);

  const send = useCallback(async (status, optsOverride) => {
    if (!token) return;
    setSubmitting(true);
    setErr('');
    try {
      const res = await adminApi.rsvpRespond(token, status);
      const name = String(res?.invitation?.full_name || '').trim();
      if (name) setGuestName(name);
      setCurrentStatus(status);
      const opts = optsOverride || options;
      setMsg(statusLabel(status, opts));
      setReady(true);
    } catch (e) {
      setErr(e?.data?.message || 'تعذر تسجيل الرد. حاول لاحقاً.');
    } finally {
      setSubmitting(false);
    }
  }, [token, options, statusLabel]);

  useEffect(() => {
    autoStarted.current = false;
    setReady(false);
    setPageLoading(false);
    setSubmitting(false);
    setMsg('');
    setErr('');
    setGuestName('');
    setCurrentStatus('');
    setRsvpCfg({ enabled: true, message: '', options: DEFAULT_OPTIONS });
  }, [token]);

  useEffect(() => {
    if (!token) {
      setErr('الرابط غير مكتمل.');
      return undefined;
    }

    let cancelled = false;

    const loadInfo = async () => {
      setPageLoading(true);
      setErr('');
      try {
        const res = await adminApi.rsvpInfo(token);
        if (cancelled) return;
        applyInfo(res);
        setReady(true);
      } catch (e) {
        if (cancelled) return;
        setErr(e?.data?.message || 'تعذر فتح رابط تأكيد الحضور.');
      } finally {
        if (!cancelled) setPageLoading(false);
      }
    };

    const runAuto = async () => {
      if (autoStarted.current) return;
      autoStarted.current = true;
      setSubmitting(true);
      setErr('');
      try {
        const res = await adminApi.rsvpRespond(token, autoStatus);
        if (cancelled) return;
        const name = String(res?.invitation?.full_name || '').trim();
        if (name) setGuestName(name);
        setCurrentStatus(autoStatus);
        setMsg(statusLabel(autoStatus, DEFAULT_OPTIONS));
        setReady(true);
        adminApi.rsvpInfo(token).then((info) => {
          if (cancelled) return;
          const opts = applyInfo(info);
          setMsg(statusLabel(autoStatus, opts));
        }).catch(() => {});
      } catch (e) {
        if (cancelled) return;
        setErr(e?.data?.message || 'تعذر تسجيل الرد. حاول لاحقاً.');
        await loadInfo();
      } finally {
        if (!cancelled) setSubmitting(false);
      }
    };

    if (auto) {
      runAuto();
    } else {
      loadInfo();
    }

    return () => {
      cancelled = true;
    };
  }, [token, auto, autoStatus, applyInfo, statusLabel]);

  const isDeclined = useMemo(() => {
    const s = String(currentStatus || '').toLowerCase();
    return s === 'declined' || s === String(noOption.key || '').toLowerCase();
  }, [currentStatus, noOption.key]);

  const isConfirmed = useMemo(() => {
    const s = String(currentStatus || '').toLowerCase();
    return s === 'confirmed' || s === String(yesOption.key || '').toLowerCase();
  }, [currentStatus, yesOption.key]);

  const phase = pickPhase({ token, pageLoading, submitting, err, msg, ready });
  const displayStatus = currentStatus;
  const showAttendanceQr = isConfirmed && token && (phase === 'success' || (phase === 'form' && !!displayStatus));

  return (
    <div className={styles.page} dir="rtl">
      <div className={styles.cardOuter}>
        <div className={styles.cardHeader}>
          <div className={styles.badge} aria-hidden>📋</div>
          <h1 className={styles.title}>تأكيد الحضور</h1>
          {guestName ? <p className={styles.guest}>مرحباً، {guestName}</p> : null}
        </div>

        <div className={styles.cardBody}>
          {phase === 'loading' && (
            <div className={styles.loadingBox}>
              <div className={styles.spinner} aria-hidden />
              جاري تحميل الدعوة…
            </div>
          )}

          {phase === 'submitting' && (
            <div className={styles.loadingBox}>
              <div className={styles.spinner} aria-hidden />
              جاري تسجيل ردك…
            </div>
          )}

          {phase === 'form' && displayStatus && !msg ? (
            <div className={styles.statusRow}>
              <span className={styles.statusLabel}>حالتك الحالية:</span>
              <span className={`${styles.statusPill} ${statusTone(displayStatus)}`}>
                {statusLabel(displayStatus)}
              </span>
            </div>
          ) : null}

          {phase === 'success' && isDeclined && (
            <div className={styles.declinedFlow}>
              <div className={styles.declinedBox}>
                <div className={styles.declinedHeader}>
                  <div className={styles.declinedIcon} aria-hidden>✓</div>
                  <p className={styles.declinedTitle}>تم استلام ردك</p>
                </div>

                <div className={styles.declinedChoiceRow}>
                  <span className={styles.declinedChoiceLabel}>اختيارك</span>
                  <span className={styles.declinedChoicePill}>{msg}</span>
                </div>

                <div className={styles.declinedMessage}>
                  <p>كنا نتمنى حضورك ومشاركتك معنا، فوجودك يضيف قيمة جميلة للفعالية.</p>
                  <p>نتفهم ظروفك ونتمنى أن تتاح لنا فرصة لقائك في مناسبة قادمة، وسيكون من دواعي سرورنا استقبالك متى ما سنحت لك الفرصة.</p>
                </div>
              </div>

              <div className={styles.declinedCta}>
                <div className={styles.declinedCtaHead}>
                  <p className={styles.declinedCtaTitle}>غيّرت رأيك؟</p>
                  <p className={styles.declinedCtaSub}>نحن بانتظارك</p>
                </div>
                <button
                  type="button"
                  className={styles.btnYesHighlight}
                  disabled={submitting}
                  onClick={() => send(yesOption.key)}
                >
                  {yesOption.label}
                </button>
                <div className={styles.qrNoteProminent}>
                  <span className={styles.qrNoteIcon} aria-hidden>📱</span>
                  <p className={styles.qrNoteText}>
                    إذا قررت الحضور، <strong>يُرجى إبراز رمز QR</strong> عند الدخول للفعالية.
                  </p>
                </div>
              </div>
            </div>
          )}

          {phase === 'success' && !isDeclined && (
            <div className={styles.successBox}>
              <div className={styles.successIcon} aria-hidden>✓</div>
              <p className={styles.successTitle}>تم تسجيل ردك بنجاح</p>
              <p className={styles.successText}>
                اختيارك: <strong>{msg}</strong>
                <br /><br />
                شكراً لك — نتطلع لاستقبالكم.
              </p>
            </div>
          )}

          {phase === 'form' && !(isConfirmed && displayStatus) && (
            <div className={styles.actions}>
              <button type="button" className={styles.btnYes} disabled={submitting} onClick={() => send(yesOption.key)}>
                {yesOption.label}
              </button>
              <button type="button" className={styles.btnNo} disabled={submitting} onClick={() => send(noOption.key)}>
                {noOption.label}
              </button>
            </div>
          )}

          {showAttendanceQr ? (
            <div style={{ marginTop: phase === 'success' ? '1rem' : '0.5rem' }}>
              <AttendanceQr token={token} />
            </div>
          ) : null}

          {phase === 'form' && displayStatus && !isConfirmed ? (
            <p className={styles.changeHint}>يمكنك تغيير ردك بالضغط على أحد الخيارين.</p>
          ) : null}

          {phase === 'error' && err ? (
            <div className={styles.errorBox}>{err}</div>
          ) : null}

          {phase !== 'loading' && phase !== 'submitting' && !showAttendanceQr && !(phase === 'success' && isDeclined) ? (
            <p className={styles.footerNote}>
              يُرجى إبراز رمز QR عند الدخول للفعالية.
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
