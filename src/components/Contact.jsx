import React, { useState } from 'react';
import { useScrollReveal } from '../hooks/useScrollReveal';
import { useAppData } from '../context/AppDataContext';
import styles from './Contact.module.css';

function Contact() {
  const ref = useScrollReveal();
  const { setBookings } = useAppData();
  const [form, setForm] = useState({ name: '', mobile: '', service: '', dateFrom: '', dateTo: '', time: '', message: '' });
  const [errors, setErrors] = useState({});
  const [success, setSuccess] = useState(false);

  const validate = () => {
    const e = {};
    if (!form.name.trim()) e.name = 'الاسم مطلوب';
    if (!form.mobile.trim()) e.mobile = 'رقم الجوال مطلوب';
    else if (!/^[\d\s+\-()]{8,}$/.test(form.mobile.replace(/\s/g, ''))) e.mobile = 'رقم جوال غير صالح';
    if (!form.service.trim()) e.service = 'الخدمة مطلوبة';
    if (!form.dateFrom.trim()) e.dateFrom = 'تاريخ البداية مطلوب';
    if (!form.dateTo.trim()) e.dateTo = 'تاريخ النهاية مطلوب';
    if (form.dateFrom && form.dateTo && form.dateFrom > form.dateTo) e.dateTo = 'تاريخ النهاية يجب أن يكون بعد البداية';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = (ev) => {
    ev.preventDefault();
    if (!validate()) return;
    setBookings((prev) => [
      ...prev,
      {
        id: Date.now(),
        name: form.name.trim(),
        email: '',
        mobile: form.mobile.trim(),
        subject: form.service,
        date: `${form.dateFrom} إلى ${form.dateTo}`,
        dateFrom: form.dateFrom,
        dateTo: form.dateTo,
        time: form.time.trim() || '',
        status: 'pending',
        message: form.message.trim(),
      },
    ]);
    setSuccess(true);
    setForm({ name: '', mobile: '', service: '', dateFrom: '', dateTo: '', time: '', message: '' });
    setErrors({});
  };

  const handleChange = (field, value) => {
    setForm((f) => ({ ...f, [field]: value }));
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
                <option value="مؤتمر">مؤتمر</option>
                <option value="معرض">معرض</option>
                <option value="تصوير وتوثيق">تصوير وتوثيق</option>
                <option value="فعالية">فعالية</option>
                <option value="استفسار عام">استفسار عام</option>
              </select>
              {errors.service && <span className={styles.error}>{errors.service}</span>}
            </label>
            <label className={styles.label}>
              <span className={styles.labelText}>التاريخ (من — إلى)</span>
              <div className={styles.dateRange}>
                <input
                  type="date"
                  className={`${styles.input} ${errors.dateFrom ? styles.inputError : ''}`}
                  placeholder="من"
                  value={form.dateFrom}
                  onChange={(e) => handleChange('dateFrom', e.target.value)}
                  min={new Date().toISOString().slice(0, 10)}
                />
                <span className={styles.dateRangeSep}>إلى</span>
                <input
                  type="date"
                  className={`${styles.input} ${errors.dateTo ? styles.inputError : ''}`}
                  placeholder="إلى"
                  value={form.dateTo}
                  onChange={(e) => handleChange('dateTo', e.target.value)}
                  min={form.dateFrom || new Date().toISOString().slice(0, 10)}
                />
              </div>
              {(errors.dateFrom || errors.dateTo) && <span className={styles.error}>{errors.dateFrom || errors.dateTo}</span>}
            </label>
            <label className={styles.label}>
              <span className={styles.labelText}>الوقت</span>
              <select
                className={`${styles.select} ${errors.time ? styles.inputError : ''}`}
                value={form.time}
                onChange={(e) => handleChange('time', e.target.value)}
              >
                <option value="">اختر الوقت</option>
                <optgroup label="صباح">
                  <option value="06:00">٦:٠٠ صباحاً</option>
                  <option value="07:00">٧:٠٠ صباحاً</option>
                  <option value="08:00">٨:٠٠ صباحاً</option>
                  <option value="09:00">٩:٠٠ صباحاً</option>
                  <option value="10:00">١٠:٠٠ صباحاً</option>
                  <option value="11:00">١١:٠٠ صباحاً</option>
                  <option value="12:00">١٢:٠٠ ظهراً</option>
                </optgroup>
                <optgroup label="مساء">
                  <option value="13:00">١:٠٠ مساءً</option>
                  <option value="14:00">٢:٠٠ مساءً</option>
                  <option value="15:00">٣:٠٠ مساءً</option>
                  <option value="16:00">٤:٠٠ مساءً</option>
                  <option value="17:00">٥:٠٠ مساءً</option>
                  <option value="18:00">٦:٠٠ مساءً</option>
                  <option value="19:00">٧:٠٠ مساءً</option>
                  <option value="20:00">٨:٠٠ مساءً</option>
                  <option value="21:00">٩:٠٠ مساءً</option>
                </optgroup>
              </select>
            </label>
            <label className={styles.label}>
              <span className={styles.labelText}>احتياجاتك</span>
              <textarea
                className={`${styles.textarea} ${errors.message ? styles.inputError : ''}`}
                placeholder="احتياجاتك (اختياري)..."
                value={form.message}
                onChange={(e) => handleChange('message', e.target.value)}
                rows={4}
              />
              {errors.message && <span className={styles.error}>{errors.message}</span>}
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
                <button type="submit" className={styles.submit}>إرسال</button>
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
