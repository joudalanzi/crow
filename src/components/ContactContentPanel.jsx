import React, { useCallback, useEffect, useState } from 'react';
import { useAppData } from '../context/AppDataContext';
import { adminApi, extractApiErrorMessage } from '../utils/api';
import styles from '../pages/AdminDashboard.module.css';

/** محتوى قسم «تواصل معنا» — النصوص فقط (النموذج ثابت) */
export default function ContactContentPanel({ canEdit }) {
  const { refreshContactFromAPI, applyContactContent } = useAppData();
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setErr('');
    try {
      const res = await adminApi.contactContent();
      setForm({
        tag: res.tag || '',
        title: res.title || '',
        description: res.description || '',
        location_title: res.location?.title || '',
        location_text: res.location?.text || '',
        phone_title: res.phone?.title || '',
        phone_text: res.phone?.text || '',
        email_title: res.email?.title || '',
        email_text: res.email?.text || '',
      });
    } catch (e) {
      setErr(extractApiErrorMessage(e, 'تعذّر تحميل محتوى تواصل معنا'));
      setForm(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const save = async () => {
    if (!form || !canEdit) return;
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      const res = await adminApi.updateContactContent({ ...form });
      applyContactContent(res);
      await load();
      await refreshContactFromAPI();
      setMsg('تم حفظ محتوى «تواصل معنا» — حدّث الصفحة الرئيسية (F5) إن لم يظهر التغيير');
    } catch (e) {
      setErr(extractApiErrorMessage(e, 'تعذّر حفظ محتوى تواصل معنا'));
    } finally {
      setSaving(false);
    }
  };

  if (loading && !form) {
    return <p className={styles.meta}>جاري تحميل محتوى «تواصل معنا»…</p>;
  }
  if (!form) {
    return err ? <p className={styles.meta} style={{ color: '#dc2626' }}>{err}</p> : null;
  }

  return (
    <div>
      <p className={styles.meta} style={{ marginBottom: '1rem' }}>
        العناوين والنصوص في قسم «تواصل معنا». نموذج الحجز ثابت ولا يُعدَّل من هنا.
      </p>
      {err ? <p className={styles.meta} style={{ color: '#dc2626' }}>{err}</p> : null}
      {msg ? <p className={styles.meta} style={{ color: '#059669' }}>{msg}</p> : null}

      <label className={styles.field}>
        <span>الشارة (Badge)</span>
        <input type="text" value={form.tag} disabled={!canEdit} onChange={(e) => setForm((f) => ({ ...f, tag: e.target.value }))} />
      </label>
      <label className={styles.field}>
        <span>العنوان</span>
        <input type="text" value={form.title} disabled={!canEdit} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} />
      </label>
      <label className={styles.field}>
        <span>الوصف</span>
        <textarea value={form.description} disabled={!canEdit} rows={3} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
      </label>

      <h5 style={{ margin: '1.25rem 0 0.5rem' }}>بطاقة الموقع</h5>
      <label className={styles.field}>
        <span>عنوان البطاقة</span>
        <input type="text" value={form.location_title} disabled={!canEdit} onChange={(e) => setForm((f) => ({ ...f, location_title: e.target.value }))} />
      </label>
      <label className={styles.field}>
        <span>الموقع</span>
        <input type="text" value={form.location_text} disabled={!canEdit} onChange={(e) => setForm((f) => ({ ...f, location_text: e.target.value }))} />
      </label>

      <h5 style={{ margin: '1.25rem 0 0.5rem' }}>بطاقة الهاتف</h5>
      <label className={styles.field}>
        <span>عنوان البطاقة</span>
        <input type="text" value={form.phone_title} disabled={!canEdit} onChange={(e) => setForm((f) => ({ ...f, phone_title: e.target.value }))} />
      </label>
      <label className={styles.field}>
        <span>رقم الهاتف</span>
        <input type="text" value={form.phone_text} disabled={!canEdit} onChange={(e) => setForm((f) => ({ ...f, phone_text: e.target.value }))} />
      </label>

      <h5 style={{ margin: '1.25rem 0 0.5rem' }}>بطاقة البريد</h5>
      <label className={styles.field}>
        <span>عنوان البطاقة</span>
        <input type="text" value={form.email_title} disabled={!canEdit} onChange={(e) => setForm((f) => ({ ...f, email_title: e.target.value }))} />
      </label>
      <label className={styles.field}>
        <span>البريد الإلكتروني</span>
        <input type="email" value={form.email_text} disabled={!canEdit} onChange={(e) => setForm((f) => ({ ...f, email_text: e.target.value }))} />
      </label>

      {canEdit && (
        <div className={styles.formActions}>
          <button type="button" className={styles.submitBtn} onClick={save} disabled={saving}>
            {saving ? 'جاري الحفظ…' : 'حفظ المحتوى'}
          </button>
        </div>
      )}
    </div>
  );
}
