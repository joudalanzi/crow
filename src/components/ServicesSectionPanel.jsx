import React, { useCallback, useEffect, useState } from 'react';
import { useAppData } from '../context/AppDataContext';
import { adminApi, extractApiErrorMessage } from '../utils/api';
import styles from '../pages/AdminDashboard.module.css';

/** نصوص عنوان قسم «خدماتنا» — داخل تبويب إدارة الفعاليات والخدمات */
export default function ServicesSectionPanel({ canEdit }) {
  const { refreshServicesSectionFromAPI, applyServicesSection } = useAppData();
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setErr('');
    try {
      const res = await adminApi.servicesSection();
      setForm({
        tag: res.tag || '',
        title: res.title || '',
        subtitle: res.subtitle || '',
      });
    } catch (e) {
      setErr(extractApiErrorMessage(e, 'تعذّر تحميل نصوص قسم الخدمات'));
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
      const res = await adminApi.updateServicesSection({ ...form });
      applyServicesSection(res);
      await load();
      await refreshServicesSectionFromAPI();
      setMsg('تم حفظ نصوص قسم الخدمات — حدّث الصفحة الرئيسية (F5) إن لم يظهر التغيير');
    } catch (e) {
      setErr(extractApiErrorMessage(e, 'تعذّر حفظ نصوص قسم الخدمات'));
    } finally {
      setSaving(false);
    }
  };

  if (loading && !form) {
    return <p className={styles.meta}>جاري تحميل نصوص قسم الخدمات…</p>;
  }
  if (!form) {
    return err ? <p className={styles.meta} style={{ color: '#dc2626' }}>{err}</p> : null;
  }

  return (
    <div className={styles.formCard} style={{ marginBottom: '1.25rem' }}>
      <button
        type="button"
        className={styles.secondaryBtn}
        style={{ marginBottom: open ? 12 : 0 }}
        onClick={() => setOpen((v) => !v)}
      >
        {open ? '▾' : '▸'} نصوص قسم خدماتنا
      </button>

      {open && (
        <>
          <p className={styles.meta} style={{ marginBottom: '1rem' }}>
            الشارة والعنوان والوصف فوق بطاقات الخدمات في الصفحة الرئيسية.
          </p>
          {err ? <p className={styles.meta} style={{ color: '#dc2626' }}>{err}</p> : null}
          {msg ? <p className={styles.meta} style={{ color: '#059669' }}>{msg}</p> : null}

          <label className={styles.field}>
            <span>الشارة (Badge)</span>
            <input type="text" value={form.tag} disabled={!canEdit} onChange={(e) => setForm((f) => ({ ...f, tag: e.target.value }))} placeholder="خدماتنا" />
          </label>
          <label className={styles.field}>
            <span>العنوان</span>
            <input type="text" value={form.title} disabled={!canEdit} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} placeholder="ما الذي نقدمه؟" />
          </label>
          <label className={styles.field}>
            <span>الوصف</span>
            <textarea value={form.subtitle} disabled={!canEdit} rows={3} onChange={(e) => setForm((f) => ({ ...f, subtitle: e.target.value }))} />
          </label>

          {canEdit && (
            <div className={styles.formActions}>
              <button type="button" className={styles.submitBtn} onClick={save} disabled={saving}>
                {saving ? 'جاري الحفظ…' : 'حفظ النصوص'}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
