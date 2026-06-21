import React, { useCallback, useEffect, useState } from 'react';
import { useAppData } from '../context/AppDataContext';
import { adminApi, extractApiErrorMessage } from '../utils/api';
import styles from '../pages/AdminDashboard.module.css';

/** نصوص قسم المدونة — داخل تبويب إدارة المدونة */
export default function BlogSectionPanel({ canEdit }) {
  const { refreshBlogSectionFromAPI, applyBlogSection } = useAppData();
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
      const res = await adminApi.blogSection();
      setForm({
        section_title: res.section_title || '',
        section_subtitle: res.section_subtitle || '',
        page_title: res.page_title || '',
        page_subtitle: res.page_subtitle || '',
        show_more: res.show_more || '',
        show_less: res.show_less || '',
        read_more: res.read_more || '',
      });
    } catch (e) {
      setErr(extractApiErrorMessage(e, 'تعذّر تحميل نصوص المدونة'));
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
      const res = await adminApi.updateBlogSection({ ...form });
      applyBlogSection(res);
      await load();
      await refreshBlogSectionFromAPI();
      setMsg('تم حفظ نصوص المدونة — حدّث الصفحة (F5) إن لم يظهر التغيير');
    } catch (e) {
      setErr(extractApiErrorMessage(e, 'تعذّر حفظ نصوص المدونة'));
    } finally {
      setSaving(false);
    }
  };

  if (loading && !form) {
    return <p className={styles.meta}>جاري تحميل نصوص المدونة…</p>;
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
        {open ? '▾' : '▸'} نصوص قسم المدونة
      </button>

      {open && (
        <>
          <p className={styles.meta} style={{ marginBottom: '1rem' }}>
            العناوين والأزرار فوق بطاقات المقالات في الرئيسية وصفحة المدونة.
          </p>
          {err ? <p className={styles.meta} style={{ color: '#dc2626' }}>{err}</p> : null}
          {msg ? <p className={styles.meta} style={{ color: '#059669' }}>{msg}</p> : null}

          <h5 style={{ margin: '0 0 0.75rem' }}>القسم في الصفحة الرئيسية</h5>
          <label className={styles.field}>
            <span>العنوان</span>
            <input type="text" value={form.section_title} disabled={!canEdit} onChange={(e) => setForm((f) => ({ ...f, section_title: e.target.value }))} placeholder="أحدث المقالات" />
          </label>
          <label className={styles.field}>
            <span>الوصف</span>
            <textarea value={form.section_subtitle} disabled={!canEdit} rows={3} onChange={(e) => setForm((f) => ({ ...f, section_subtitle: e.target.value }))} />
          </label>

          <h5 style={{ margin: '1.25rem 0 0.75rem' }}>صفحة المدونة (/blog)</h5>
          <label className={styles.field}>
            <span>عنوان الصفحة</span>
            <input type="text" value={form.page_title} disabled={!canEdit} onChange={(e) => setForm((f) => ({ ...f, page_title: e.target.value }))} placeholder="المدونة" />
          </label>
          <label className={styles.field}>
            <span>وصف الصفحة</span>
            <textarea value={form.page_subtitle} disabled={!canEdit} rows={3} onChange={(e) => setForm((f) => ({ ...f, page_subtitle: e.target.value }))} />
          </label>

          <h5 style={{ margin: '1.25rem 0 0.75rem' }}>الأزرار والروابط</h5>
          <label className={styles.field}>
            <span>زر عرض المزيد</span>
            <input type="text" value={form.show_more} disabled={!canEdit} onChange={(e) => setForm((f) => ({ ...f, show_more: e.target.value }))} />
          </label>
          <label className={styles.field}>
            <span>زر عرض أقل</span>
            <input type="text" value={form.show_less} disabled={!canEdit} onChange={(e) => setForm((f) => ({ ...f, show_less: e.target.value }))} />
          </label>
          <label className={styles.field}>
            <span>رابط اقرأ المزيد</span>
            <input type="text" value={form.read_more} disabled={!canEdit} onChange={(e) => setForm((f) => ({ ...f, read_more: e.target.value }))} />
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
