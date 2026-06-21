import React, { useCallback, useEffect, useState } from 'react';
import { useAppData } from '../context/AppDataContext';
import { adminApi, extractApiErrorMessage, storagePublicUrl } from '../utils/api';
import { isBlockedUploadFile, isImageFile, isImagePath, BLOCKED_UPLOAD_MESSAGE } from '../utils/uploadValidation';
import styles from '../pages/AdminDashboard.module.css';

function LogoPreview({ preview, fileName, storedPath }) {
  const src = preview || (storedPath ? storagePublicUrl(storedPath) : '');
  const showImage = preview
    ? preview.startsWith('blob:') || preview.startsWith('data:image/') || isImagePath(preview)
    : isImagePath(storedPath);
  if (showImage && src) {
    return <img src={src} alt="" className={styles.listThumb} style={{ maxWidth: 280, marginBottom: 8 }} />;
  }
  if (fileName || storedPath) {
    return <p className={styles.meta} style={{ marginBottom: 8 }}>الملف: {fileName || storedPath.split('/').pop()}</p>;
  }
  return null;
}

/** محتوى الواجهة الرئيسية (الهيرو + الشعار) — بجانب سيو الرئيسية */
export default function HomeContentPanel({ canEdit }) {
  const { refreshHomeFromAPI, applyHomeHero } = useAppData();
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setErr('');
    try {
      const res = await adminApi.homeContent();
      setForm({
        badge: res.badge || '',
        title: res.title || '',
        description: res.description || '',
        brand: res.brand || '',
        tagline: res.tagline || '',
        logo: res.logo || '',
        logo_file: null,
        logo_preview: '',
        logo_file_name: '',
        clear_logo: false,
      });
    } catch (e) {
      setErr(extractApiErrorMessage(e, 'تعذّر تحميل محتوى الواجهة'));
      setForm(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const onLogoChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (isBlockedUploadFile(file)) {
      setErr(BLOCKED_UPLOAD_MESSAGE);
      e.target.value = '';
      return;
    }
    setErr('');
    const preview = isImageFile(file) ? URL.createObjectURL(file) : '';
    setForm((f) => {
      if (f?.logo_preview?.startsWith('blob:')) URL.revokeObjectURL(f.logo_preview);
      return { ...f, logo_file: file, logo_preview: preview, logo_file_name: file.name, clear_logo: false };
    });
  };

  const clearLogo = () => {
    setForm((f) => {
      if (f?.logo_preview?.startsWith('blob:')) URL.revokeObjectURL(f.logo_preview);
      return { ...f, logo: '', logo_file: null, logo_preview: '', logo_file_name: '', clear_logo: true };
    });
  };

  const save = async () => {
    if (!form || !canEdit) return;
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      let res;
      if (form.logo_file || form.clear_logo) {
        const fd = new FormData();
        fd.append('badge', form.badge || '');
        fd.append('title', form.title || '');
        fd.append('description', form.description || '');
        fd.append('brand', form.brand || '');
        fd.append('tagline', form.tagline || '');
        if (form.logo_file) fd.append('logo', form.logo_file);
        if (form.clear_logo) fd.append('clear_logo', '1');
        res = await adminApi.updateHomeContent(fd);
      } else {
        res = await adminApi.updateHomeContent({
          badge: form.badge || '',
          title: form.title || '',
          description: form.description || '',
          brand: form.brand || '',
          tagline: form.tagline || '',
        });
      }
      applyHomeHero(res);
      await load();
      await refreshHomeFromAPI();
      setMsg('تم حفظ محتوى الواجهة — حدّث الصفحة الرئيسية (F5) إن لم يظهر التغيير');
    } catch (e) {
      setErr(extractApiErrorMessage(e, 'تعذّر حفظ محتوى الواجهة'));
    } finally {
      setSaving(false);
    }
  };

  if (loading && !form) {
    return <p className={styles.meta}>جاري تحميل محتوى الواجهة…</p>;
  }
  if (!form) {
    return err ? <p className={styles.meta} style={{ color: '#dc2626' }}>{err}</p> : null;
  }

  return (
    <div>
      <p className={styles.meta} style={{ marginBottom: '1rem' }}>
        النصوص والشعار في الهيرو وشريط التنقل. أزرار «احجز الآن» و«خدماتنا» و«احجز فعاليتك» ثابتة ولا تُعدّل من هنا.
      </p>
      {err ? <p className={styles.meta} style={{ color: '#dc2626' }}>{err}</p> : null}
      {msg ? <p className={styles.meta} style={{ color: '#059669' }}>{msg}</p> : null}

      <label className={styles.field}>
        <span>الشارة (Badge)</span>
        <input type="text" value={form.badge} disabled={!canEdit} onChange={(e) => setForm((f) => ({ ...f, badge: e.target.value }))} placeholder="شريكك في تنظيم الفعاليات" />
      </label>
      <label className={styles.field}>
        <span>العنوان الرئيسي</span>
        <input type="text" value={form.title} disabled={!canEdit} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} />
      </label>
      <label className={styles.field}>
        <span>الوصف</span>
        <textarea value={form.description} disabled={!canEdit} rows={4} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
      </label>
      <label className={styles.field}>
        <span>اسم العلامة (النافبار)</span>
        <input type="text" value={form.brand} disabled={!canEdit} onChange={(e) => setForm((f) => ({ ...f, brand: e.target.value }))} placeholder="غراب" />
      </label>
      <label className={styles.field}>
        <span>الشعار النصي (النافبار)</span>
        <input type="text" value={form.tagline} disabled={!canEdit} onChange={(e) => setForm((f) => ({ ...f, tagline: e.target.value }))} placeholder="لتنظيم الفعاليات" />
      </label>
      <div className={styles.field}>
        <span>الشعار (صورة)</span>
        {!form.clear_logo && (
          <LogoPreview preview={form.logo_preview} fileName={form.logo_file_name} storedPath={form.logo} />
        )}
        {canEdit && (
          <>
            <input type="file" accept="image/*" onChange={onLogoChange} />
            {((form.logo_preview || form.logo_file_name || form.logo) && !form.clear_logo) || form.logo_file ? (
              <button type="button" className={styles.dangerBtn} style={{ marginTop: 8 }} onClick={clearLogo}>
                إزالة الشعار
              </button>
            ) : null}
          </>
        )}
      </div>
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
