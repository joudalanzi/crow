import React, { useState } from 'react';
import { useScrollReveal } from '../hooks/useScrollReveal';
import { useAppData } from '../context/AppDataContext';
import styles from './Contact.module.css';

function Contact() {
  const ref = useScrollReveal();
  const { setBookings } = useAppData();
  const [form, setForm] = useState({ name: '', email: '', subject: '', date: '', message: '' });
  const [errors, setErrors] = useState({});
  const [success, setSuccess] = useState(false);

  const validate = () => {
    const e = {};
    if (!form.name.trim()) e.name = 'الاسم مطلوب';
    if (!form.email.trim()) e.email = 'البريد الإلكتروني مطلوب';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) e.email = 'بريد غير صالح';
    if (!form.date.trim()) e.date = 'التاريخ مطلوب';
    if (!form.message.trim()) e.message = 'الرسالة مطلوبة';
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
        email: form.email.trim(),
        date: form.date,
        subject: form.subject || form.message?.slice(0, 50) || 'تواصل',
        status: 'pending',
        message: form.message.trim(),
      },
    ]);
    setSuccess(true);
    setForm({ name: '', email: '', subject: '', date: '', message: '' });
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
              <span className={styles.labelText}>البريد الإلكتروني</span>
              <input
                type="email"
                className={`${styles.input} ${errors.email ? styles.inputError : ''}`}
                placeholder="example@email.com"
                value={form.email}
                onChange={(e) => handleChange('email', e.target.value)}
              />
              {errors.email && <span className={styles.error}>{errors.email}</span>}
            </label>
            <label className={styles.label}>
              <span className={styles.labelText}>الموضوع</span>
              <select
                className={styles.select}
                value={form.subject}
                onChange={(e) => handleChange('subject', e.target.value)}
              >
                <option value="">اختر الموضوع</option>
                <option value="مؤتمر">مؤتمر</option>
                <option value="معرض">معرض</option>
                <option value="تصوير">تصوير وتوثيق</option>
                <option value="استفسار">استفسار عام</option>
              </select>
            </label>
            <label className={styles.label}>
              <span className={styles.labelText}>التاريخ</span>
              <input
                type="date"
                className={`${styles.input} ${errors.date ? styles.inputError : ''}`}
                value={form.date}
                onChange={(e) => handleChange('date', e.target.value)}
                min={new Date().toISOString().slice(0, 10)}
              />
              {errors.date && <span className={styles.error}>{errors.date}</span>}
              {/* عند ربط الباك اند: استدعاء API عند تغيير التاريخ للتحقق من وجود حجز */}
            </label>
            <label className={styles.label}>
              <span className={styles.labelText}>الرسالة</span>
              <textarea
                className={`${styles.textarea} ${errors.message ? styles.inputError : ''}`}
                placeholder="رسالتك..."
                value={form.message}
                onChange={(e) => handleChange('message', e.target.value)}
                rows={4}
              />
              {errors.message && <span className={styles.error}>{errors.message}</span>}
            </label>
            <div className={styles.submitRow}>
              {success && (
                <span className={styles.successMessage}>
                  <span className={styles.successCheck} aria-hidden>✓</span>
                  تم الإرسال بنجاح
                </span>
              )}
              <button type="submit" className={styles.submit}>إرسال</button>
            </div>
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
