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

const SOCIAL_FIELDS = [
  { key: 'x', label: 'X (Twitter)' },
  { key: 'instagram', label: 'Instagram' },
  { key: 'tiktok', label: 'TikTok' },
  { key: 'linkedin', label: 'LinkedIn' },
];

function socialFormKey(key) {
  return `social_${key}_url`;
}

/** محتوى الفوتر: الشعار، السوشل ميديا، حقوق النشر */
export default function SocialMediaContentPanel({ canEdit }) {
  const { refreshSocialMediaFromAPI, applySocialMediaContent } = useAppData();
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setErr('');
    try {
      const res = await adminApi.socialMediaContent();
      const next = {
        brand_name: res.brand_name || '',
        about_text: res.about_text || '',
        social_heading: res.social_heading || '',
        copyright: res.copyright || '',
        logo: res.logo || '',
        logo_file: null,
        logo_preview: '',
        logo_file_name: '',
        clear_logo: false,
      };
      SOCIAL_FIELDS.forEach(({ key }) => {
        const item = (res.social || []).find((s) => s.key === key);
        next[socialFormKey(key)] = item?.url || '';
      });
      setForm(next);
    } catch (e) {
      setErr(extractApiErrorMessage(e, 'تعذّر تحميل حسابات السوشل ميديا'));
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
      const hasLogoChange = form.logo_file || form.clear_logo;
      let res;
      if (hasLogoChange) {
        const fd = new FormData();
        fd.append('brand_name', form.brand_name || '');
        fd.append('about_text', form.about_text || '');
        fd.append('social_heading', form.social_heading || '');
        fd.append('copyright', form.copyright || '');
        SOCIAL_FIELDS.forEach(({ key }) => {
          fd.append(socialFormKey(key), form[socialFormKey(key)] || '');
        });
        if (form.logo_file) fd.append('logo', form.logo_file);
        if (form.clear_logo) fd.append('clear_logo', '1');
        res = await adminApi.updateSocialMediaContent(fd);
      } else {
        const payload = {
          brand_name: form.brand_name || '',
          about_text: form.about_text || '',
          social_heading: form.social_heading || '',
          copyright: form.copyright || '',
        };
        SOCIAL_FIELDS.forEach(({ key }) => {
          payload[socialFormKey(key)] = form[socialFormKey(key)] || '';
        });
        res = await adminApi.updateSocialMediaContent(payload);
      }
      applySocialMediaContent(res);
      await load();
      await refreshSocialMediaFromAPI();
      setMsg('تم الحفظ — حدّث الموقع (F5) إن لم يظهر التغيير');
    } catch (e) {
      setErr(extractApiErrorMessage(e, 'تعذّر حفظ حسابات السوشل ميديا'));
    } finally {
      setSaving(false);
    }
  };

  if (loading && !form) {
    return <p className={styles.meta}>جاري تحميل محتوى الفوتر…</p>;
  }
  if (!form) {
    return err ? <p className={styles.meta} style={{ color: '#dc2626' }}>{err}</p> : null;
  }

  return (
    <div>
      <p className={styles.meta} style={{ marginBottom: '1rem' }}>
        تعديل شعار الفوتر، النص التعريفي، روابط السوشل ميديا، وحقوق النشر. أعمدة «روابط سريعة» و«خدماتنا» ثابتة.
      </p>
      {err ? <p className={styles.meta} style={{ color: '#dc2626' }}>{err}</p> : null}
      {msg ? <p className={styles.meta} style={{ color: '#059669' }}>{msg}</p> : null}

      <h5 style={{ marginBottom: '0.75rem' }}>الشعار والعلامة</h5>
      <label className={styles.field}>
        <span>اسم العلامة</span>
        <input type="text" value={form.brand_name} disabled={!canEdit} onChange={(e) => setForm((f) => ({ ...f, brand_name: e.target.value }))} />
      </label>
      <div className={styles.field}>
        <span>شعار الفوتر</span>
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
      <label className={styles.field}>
        <span>النص التعريفي</span>
        <textarea value={form.about_text} disabled={!canEdit} rows={3} onChange={(e) => setForm((f) => ({ ...f, about_text: e.target.value }))} />
      </label>

      <h5 style={{ margin: '1.25rem 0 0.5rem' }}>السوشل ميديا</h5>
      <label className={styles.field}>
        <span>عنوان العمود</span>
        <input type="text" value={form.social_heading} disabled={!canEdit} onChange={(e) => setForm((f) => ({ ...f, social_heading: e.target.value }))} />
      </label>
      {SOCIAL_FIELDS.map(({ key, label }) => (
        <label key={key} className={styles.field}>
          <span>رابط {label}</span>
          <input
            type="url"
            dir="ltr"
            value={form[socialFormKey(key)]}
            disabled={!canEdit}
            placeholder="https://"
            onChange={(e) => setForm((f) => ({ ...f, [socialFormKey(key)]: e.target.value }))}
          />
        </label>
      ))}

      <h5 style={{ margin: '1.25rem 0 0.5rem' }}>أسفل الصفحة</h5>
      <label className={styles.field}>
        <span>حقوق النشر</span>
        <input type="text" value={form.copyright} disabled={!canEdit} onChange={(e) => setForm((f) => ({ ...f, copyright: e.target.value }))} />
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
