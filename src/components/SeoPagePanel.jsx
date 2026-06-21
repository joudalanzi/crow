import React, { useCallback, useEffect, useState } from 'react';
import { useAppData } from '../context/AppDataContext';
import { adminApi, extractApiErrorMessage } from '../utils/api';
import styles from '../pages/AdminDashboard.module.css';

/**
 * Inline SEO editor — embedded inside existing admin tabs (blog, services).
 * Does not add a separate dashboard screen.
 */
export default function SeoPagePanel({ pageKey, canEdit, title = 'إعدادات السيو' }) {
  const { refreshSeoFromAPI } = useAppData();
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setErr('');
    try {
      const res = await adminApi.seoPage(pageKey);
      setForm({
        title: res.title || '',
        description: res.description || '',
        keywords: res.keywords || '',
        canonical_url: res.canonical_url || '',
      });
    } catch (e) {
      setErr(extractApiErrorMessage(e, 'تعذّر تحميل إعدادات السيو'));
      setForm(null);
    } finally {
      setLoading(false);
    }
  }, [pageKey]);

  useEffect(() => {
    load();
  }, [load]);

  const save = async () => {
    if (!form || !canEdit) return;
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      await adminApi.updateSeo(pageKey, {
        title: form.title || null,
        description: form.description || null,
        keywords: form.keywords || null,
      });
      await load();
      await refreshSeoFromAPI();
      setMsg('تم حفظ السيو');
    } catch (e) {
      setErr(extractApiErrorMessage(e, 'تعذّر حفظ إعدادات السيو'));
    } finally {
      setSaving(false);
    }
  };

  if (loading && !form) {
    return <p className={styles.meta}>جاري تحميل إعدادات السيو…</p>;
  }
  if (!form) return err ? <p className={styles.meta} style={{ color: '#dc2626' }}>{err}</p> : null;

  return (
    <div className={styles.formCard} style={{ marginBottom: '1.25rem' }}>
      <button
        type="button"
        className={styles.secondaryBtn}
        style={{ marginBottom: open ? 12 : 0 }}
        onClick={() => setOpen((v) => !v)}
      >
        {open ? '▾' : '▸'} {title}
      </button>

      {open && (
        <>
          {form.canonical_url ? (
            <p className={styles.meta} style={{ marginBottom: 8 }}>
              الرابط الكانونيكي (تلقائي): {form.canonical_url}
            </p>
          ) : null}
          {err ? <p className={styles.meta} style={{ color: '#dc2626' }}>{err}</p> : null}
          {msg ? <p className={styles.meta} style={{ color: '#059669' }}>{msg}</p> : null}

          <label className={styles.field}>
            <span>عنوان الصفحة (Title)</span>
            <input
              type="text"
              value={form.title}
              disabled={!canEdit}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="عنوان يظهر في جوجل والسوشيال"
            />
          </label>

          <label className={styles.field}>
            <span>الوصف (Description)</span>
            <textarea
              value={form.description}
              disabled={!canEdit}
              rows={3}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="وصف مختصر"
            />
          </label>

          <label className={styles.field}>
            <span>الكلمات المفتاحية</span>
            <input
              type="text"
              value={form.keywords}
              disabled={!canEdit}
              onChange={(e) => setForm((f) => ({ ...f, keywords: e.target.value }))}
              placeholder="كلمات مفصولة بفاصلة"
            />
          </label>

          {canEdit && (
            <div className={styles.formActions}>
              <button type="button" className={styles.submitBtn} onClick={save} disabled={saving}>
                {saving ? 'جاري الحفظ…' : 'حفظ السيو'}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
