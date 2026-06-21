import React, { useCallback, useEffect, useState } from 'react';
import { useAppData } from '../context/AppDataContext';
import { adminApi, extractApiErrorMessage } from '../utils/api';
import styles from '../pages/AdminDashboard.module.css';

/** محتوى قسم «من نحن» — بجانب سيو صفحة من نحن */
export default function AboutContentPanel({ canEdit }) {
  const { refreshAboutFromAPI, applyAboutContent } = useAppData();
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setErr('');
    try {
      const res = await adminApi.aboutContent();
      setForm({
        tag: res.tag || '',
        heading_prefix: res.heading_prefix || '',
        heading_highlight: res.heading_highlight || '',
        vision_title: res.vision?.title || '',
        vision_text: res.vision?.text || '',
        location_title: res.location?.title || '',
        location_text: res.location?.text || '',
        phone_title: res.phone?.title || '',
        phone_text: res.phone?.text || '',
        email_title: res.email?.title || '',
        email_text: res.email?.text || '',
        extra_title: res.extra?.title || '',
        extra_text: res.extra?.text || '',
      });
    } catch (e) {
      setErr(extractApiErrorMessage(e, 'تعذّر تحميل محتوى من نحن'));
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
      const res = await adminApi.updateAboutContent({ ...form });
      applyAboutContent(res);
      await load();
      await refreshAboutFromAPI();
      setMsg('تم حفظ محتوى «من نحن» — حدّث الصفحة الرئيسية (F5) إن لم يظهر التغيير');
    } catch (e) {
      setErr(extractApiErrorMessage(e, 'تعذّر حفظ محتوى من نحن'));
    } finally {
      setSaving(false);
    }
  };

  if (loading && !form) {
    return <p className={styles.meta}>جاري تحميل محتوى «من نحن»…</p>;
  }
  if (!form) {
    return err ? <p className={styles.meta} style={{ color: '#dc2626' }}>{err}</p> : null;
  }

  return (
    <div>
      <p className={styles.meta} style={{ marginBottom: '1rem' }}>
        العناوين والنصوص في قسم «من نحن» على الصفحة الرئيسية.
      </p>
      {err ? <p className={styles.meta} style={{ color: '#dc2626' }}>{err}</p> : null}
      {msg ? <p className={styles.meta} style={{ color: '#059669' }}>{msg}</p> : null}

      <label className={styles.field}>
        <span>الشارة (Badge)</span>
        <input type="text" value={form.tag} disabled={!canEdit} onChange={(e) => setForm((f) => ({ ...f, tag: e.target.value }))} />
      </label>
      <label className={styles.field}>
        <span>عنوان القسم — الجزء الأول</span>
        <input type="text" value={form.heading_prefix} disabled={!canEdit} onChange={(e) => setForm((f) => ({ ...f, heading_prefix: e.target.value }))} placeholder="تعرف على" />
      </label>
      <label className={styles.field}>
        <span>عنوان القسم — الجزء المميّز</span>
        <input type="text" value={form.heading_highlight} disabled={!canEdit} onChange={(e) => setForm((f) => ({ ...f, heading_highlight: e.target.value }))} placeholder="شركة غراب" />
      </label>

      <h5 style={{ margin: '1.25rem 0 0.5rem' }}>رؤيتنا (البطاقة الكبيرة)</h5>
      <label className={styles.field}>
        <span>عنوان البطاقة</span>
        <input type="text" value={form.vision_title} disabled={!canEdit} onChange={(e) => setForm((f) => ({ ...f, vision_title: e.target.value }))} />
      </label>
      <label className={styles.field}>
        <span>نص الرؤية</span>
        <textarea value={form.vision_text} disabled={!canEdit} rows={5} onChange={(e) => setForm((f) => ({ ...f, vision_text: e.target.value }))} />
      </label>

      <h5 style={{ margin: '1.25rem 0 0.5rem' }}>موقعنا</h5>
      <label className={styles.field}>
        <span>عنوان البطاقة</span>
        <input type="text" value={form.location_title} disabled={!canEdit} onChange={(e) => setForm((f) => ({ ...f, location_title: e.target.value }))} />
      </label>
      <label className={styles.field}>
        <span>الموقع</span>
        <input type="text" value={form.location_text} disabled={!canEdit} onChange={(e) => setForm((f) => ({ ...f, location_text: e.target.value }))} />
      </label>

      <h5 style={{ margin: '1.25rem 0 0.5rem' }}>اتصل بنا</h5>
      <label className={styles.field}>
        <span>عنوان البطاقة</span>
        <input type="text" value={form.phone_title} disabled={!canEdit} onChange={(e) => setForm((f) => ({ ...f, phone_title: e.target.value }))} />
      </label>
      <label className={styles.field}>
        <span>رقم الهاتف</span>
        <input type="text" value={form.phone_text} disabled={!canEdit} onChange={(e) => setForm((f) => ({ ...f, phone_text: e.target.value }))} />
      </label>

      <h5 style={{ margin: '1.25rem 0 0.5rem' }}>البريد</h5>
      <label className={styles.field}>
        <span>عنوان البطاقة</span>
        <input type="text" value={form.email_title} disabled={!canEdit} onChange={(e) => setForm((f) => ({ ...f, email_title: e.target.value }))} />
      </label>
      <label className={styles.field}>
        <span>البريد الإلكتروني</span>
        <input type="email" value={form.email_text} disabled={!canEdit} onChange={(e) => setForm((f) => ({ ...f, email_text: e.target.value }))} />
      </label>

      <label className={styles.field}>
        <span>عنوان البطاقة</span>
        <input type="text" value={form.extra_title} disabled={!canEdit} onChange={(e) => setForm((f) => ({ ...f, extra_title: e.target.value }))} />
      </label>
      <label className={styles.field}>
        <span>النص</span>
        <input type="text" value={form.extra_text} disabled={!canEdit} onChange={(e) => setForm((f) => ({ ...f, extra_text: e.target.value }))} />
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
