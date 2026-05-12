import React, { useState, useRef } from 'react';
import { useScrollReveal } from '../hooks/useScrollReveal';
import { useAppData } from '../context/AppDataContext';
import { publicApi } from '../utils/api';
import styles from './Contact.module.css';

function Contact() {
  const ref = useScrollReveal();
  const dateFromRef = useRef(null);
  const dateToRef = useRef(null);
  const timeRef = useRef(null);
  const { setBookings } = useAppData();
  const [bookingServices, setBookingServices] = useState([]);
  const [form, setForm] = useState({ name: '', mobile: '', service: '', dateFrom: '', dateTo: '', time: '', message: '' });
  const [errors, setErrors] = useState({});
  const [dateFixMsg, setDateFixMsg] = useState('');
  const dateFixMsgTimerRef = useRef(null);
  const [success, setSuccess] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const flashDateFixMsg = (msg) => {
    if (!msg) return;
    setDateFixMsg(msg);
    if (dateFixMsgTimerRef.current) clearTimeout(dateFixMsgTimerRef.current);
    dateFixMsgTimerRef.current = setTimeout(() => setDateFixMsg(''), 2200);
  };

  const openPicker = (inputRef) => (e) => {
    const el = inputRef?.current;
    if (el && typeof el.showPicker === 'function') {
      e.preventDefault();
      el.showPicker();
    }
  };

  const isReady = form.name.trim() && form.mobile.trim() && form.service.trim();

  const validate = () => {
    const e = {};
    if (!form.name.trim()) e.name = 'الاسم مطلوب';
    if (!form.mobile.trim()) {
      e.mobile = 'رقم الجوال مطلوب';
    } else {
      const normalized = form.mobile.trim();
      const saPattern = /^(05\d{8}|\+9665\d{8})$/;
      if (!saPattern.test(normalized)) {
        e.mobile = 'يرجى إدخال رقم جوال سعودي بصيغة 05xxxxxxxx أو +9665xxxxxxxx';
      }
    }
    if (!form.service.trim()) e.service = 'الخدمة مطلوبة';
    if (form.dateFrom && form.dateTo && form.dateFrom > form.dateTo) e.dateTo = 'تاريخ النهاية يجب أن يكون بعد البداية';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  // قائمة الخدمات الخاصة بنموذج الحجز (مستقلة عن خدمات الرئيسية)
  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await publicApi.bookingServices();
        const list = Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []);
        if (!cancelled) setBookingServices(list);
      } catch (_) {
        if (!cancelled) setBookingServices([]);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const handleSubmit = async (ev) => {
    ev.preventDefault();
    if (!validate() || submitting) return;

    const bookingData = {
      name: form.name.trim(),
      phone: form.mobile.trim(),
      event_type: form.service,
      preferred_date: form.dateFrom || null,
      message: form.message.trim()
        ? `${form.service ? form.service + ' - ' : ''}${form.dateFrom ? 'من ' + form.dateFrom + (form.dateTo ? ' إلى ' + form.dateTo : '') + ' - ' : ''}${form.time ? form.time + ' - ' : ''}${form.message.trim()}`
        : null,
    };

    const controller = new AbortController();
    const timeoutMs = 25000;
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    setSubmitting(true);
    try {
      try {
        await publicApi.booking(bookingData, { signal: controller.signal });
      } catch (_) {
        // شبكة، مهلة، أو رفض السيرفر — احفظ محلياً كما كان سابقاً
        setBookings((prev) => [...prev, {
          id: Date.now(),
          name: form.name.trim(),
          email: '',
          mobile: form.mobile.trim(),
          subject: form.service,
          date: form.dateFrom ? `${form.dateFrom} إلى ${form.dateTo || form.dateFrom}` : '',
          dateFrom: form.dateFrom,
          dateTo: form.dateTo,
          time: form.time.trim() || '',
          status: 'pending',
          message: form.message.trim(),
        }]);
      }

      setSuccess(true);
      setForm({ name: '', mobile: '', service: '', dateFrom: '', dateTo: '', time: '', message: '' });
      setErrors({});
    } finally {
      clearTimeout(timeoutId);
      setSubmitting(false);
    }
  };

  const handleChange = (field, value) => {
    setForm((f) => {
      const next = { ...f, [field]: value };
      // توحيد قاعدة التواريخ: النهاية >= البداية
      if (field === 'dateFrom') {
        if (next.dateTo && next.dateTo < value) {
          next.dateTo = value;
          flashDateFixMsg('تنبيه: تاريخ النهاية لا يمكن أن يكون قبل تاريخ البداية. تم ضبطه تلقائياً.');
        }
      }
      if (field === 'dateTo') {
        if (next.dateFrom && value && value < next.dateFrom) {
          next.dateTo = next.dateFrom;
          flashDateFixMsg('تنبيه: تاريخ النهاية لا يمكن أن يكون قبل تاريخ البداية. تم ضبطه تلقائياً.');
        }
      }
      return next;
    });
    if (errors[field]) setErrors((e) => ({ ...e, [field]: '' }));
  };

  return (
    <section id="contact" className={styles.section} ref={ref}>
      <div className={styles.heroBlock}>
        <span className={styles.heroTag}>تواصل معنا</span>
        <h2 className={styles.heroTitle}>نرحب بكم</h2>
        <div className={styles.heroLine} />
        <p className={styles.heroDesc}>
          أخبرنا عن فعاليتك وسنرد عليكم في أقرب وقت.
        </p>
      </div>
      <div className={styles.wrapper}>
        <div className={styles.twoCol}>
          <form className={styles.form} onSubmit={handleSubmit}>
            <label className={styles.label}>
              <span className={styles.labelText}>الاسم</span>
              <input
                type="text"
                className={`${styles.input} ${errors.name ? styles.inputError : ''}`}
                placeholder="اسمك"
                value={form.name}
                onChange={(e) => handleChange('name', e.target.value)}
              />
              {errors.name && <span className={styles.error}>{errors.name}</span>}
            </label>
            <label className={styles.label}>
              <span className={styles.labelText}>رقم الجوال</span>
              <input
                type="tel"
                className={`${styles.input} ${errors.mobile ? styles.inputError : ''}`}
                placeholder="05xxxxxxxx"
                value={form.mobile}
                onChange={(e) => handleChange('mobile', e.target.value)}
              />
              {errors.mobile && <span className={styles.error}>{errors.mobile}</span>}
            </label>
            <label className={styles.label}>
              <span className={styles.labelText}>الخدمة</span>
              <select
                className={`${styles.select} ${errors.service ? styles.inputError : ''}`}
                value={form.service}
                onChange={(e) => handleChange('service', e.target.value)}
              >
                <option value="">اختر الخدمة</option>
                {(Array.isArray(bookingServices) && bookingServices.length > 0
                  ? bookingServices
                  : [
                    { id: 'fallback-1', title: 'مؤتمر' },
                    { id: 'fallback-2', title: 'معرض' },
                    { id: 'fallback-3', title: 'تصوير وتوثيق' },
                    { id: 'fallback-4', title: 'فعالية' },
                    { id: 'fallback-5', title: 'استفسار عام' },
                  ]).map((s) => {
                  const title = String(s?.title || '').trim();
                  if (!title) return null;
                  return (
                    <option key={s.id ?? title} value={title}>
                      {title}
                    </option>
                  );
                })}
              </select>
              {errors.service && <span className={styles.error}>{errors.service}</span>}
            </label>
            <label className={styles.label}>
              <span className={styles.labelText}>التاريخ (من — إلى)</span>
              <div className={styles.dateRange}>
                <div className={styles.dateTimeWrap} onClick={openPicker(dateFromRef)} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPicker(dateFromRef)(e); } }} aria-label="فتح منتقي التاريخ من">
                  <input
                    ref={dateFromRef}
                    type="date"
                    className={`${styles.input} ${styles.dateTimeInput} ${errors.dateFrom ? styles.inputError : ''}`}
                    value={form.dateFrom}
                    onChange={(e) => handleChange('dateFrom', e.target.value)}
                    min={new Date().toISOString().slice(0, 10)}
                    aria-label="التاريخ من"
                  />
                </div>
                <span className={styles.dateRangeSep}>إلى</span>
                <div className={styles.dateTimeWrap} onClick={openPicker(dateToRef)} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPicker(dateToRef)(e); } }} aria-label="فتح منتقي التاريخ إلى">
                  <input
                    ref={dateToRef}
                    type="date"
                    className={`${styles.input} ${styles.dateTimeInput} ${errors.dateTo ? styles.inputError : ''}`}
                    value={form.dateTo}
                    onChange={(e) => handleChange('dateTo', e.target.value)}
                    min={form.dateFrom || new Date().toISOString().slice(0, 10)}
                    aria-label="التاريخ إلى"
                  />
                </div>
              </div>
              {dateFixMsg && <span className={styles.error}>{dateFixMsg}</span>}
              {errors.dateTo && <span className={styles.error}>{errors.dateTo}</span>}
            </label>
            <label className={styles.label}>
              <span className={styles.labelText}>الوقت</span>
              <div className={styles.dateTimeWrap} onClick={openPicker(timeRef)} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPicker(timeRef)(e); } }} aria-label="فتح منتقي الوقت">
                <input
                  ref={timeRef}
                  type="time"
                  className={`${styles.input} ${styles.dateTimeInput}`}
                  value={form.time}
                  onChange={(e) => handleChange('time', e.target.value)}
                  step={1800}
                  aria-label="الوقت"
                />
              </div>
            </label>
            <label className={styles.label}>
              <span className={styles.labelText}>احتياجاتك</span>
              <textarea
                className={styles.textarea}
                placeholder="احتياجاتك (اختياري)..."
                value={form.message}
                onChange={(e) => handleChange('message', e.target.value)}
                rows={4}
              />
            </label>
            {success ? (
              <div className={styles.successBlock}>
                <span className={styles.successIcon} aria-hidden>✓</span>
                <h3 className={styles.successTitle}>سيتم التواصل معك</h3>
                <p className={styles.successDesc}>شكراً لتواصلك. سنراجع طلبك ونعود إليك في أقرب وقت.</p>
                <button type="button" className={styles.successReset} onClick={() => setSuccess(false)}>
                  إرسال طلب آخر
                </button>
              </div>
            ) : (
              <div className={styles.submitRow}>
                <button
                  type="submit"
                  disabled={submitting}
                  className={`${styles.submit} ${isReady ? styles.submitReady : ''}`}
                >
                  {submitting ? 'جاري الإرسال…' : 'إرسال'}
                </button>
              </div>
            )}
          </form>
          <div className={styles.sidebar}>
            <div className={styles.contactCards}>
              <div className={styles.contactCard}>
                <div className={styles.contactIcon}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                    <circle cx="12" cy="10" r="3" />
                  </svg>
                </div>
                <div>
                  <strong>الموقع</strong>
                  <p>الرياض، المربع</p>
                </div>
              </div>
              <div className={styles.contactCard}>
                <div className={styles.contactIcon}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
                  </svg>
                </div>
                <div>
                  <strong>الهاتف</strong>
                  <p>920034410</p>
                </div>
              </div>
              <div className={styles.contactCard}>
                <div className={styles.contactIcon}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
                    <polyline points="22,6 12,13 2,6" />
                  </svg>
                </div>
                <div>
                  <strong>البريد</strong>
                  <p>grow11gr@gmail.com</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default React.memo(Contact);
