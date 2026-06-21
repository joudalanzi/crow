import React, { useCallback, useEffect, useState } from 'react';
import { useAppData } from '../context/AppDataContext';
import { adminApi, extractApiErrorMessage, storagePublicUrl } from '../utils/api';
import { isBlockedUploadFile, isImageFile, isImagePath, BLOCKED_UPLOAD_MESSAGE } from '../utils/uploadValidation';
import styles from '../pages/AdminDashboard.module.css';

function CardImagePreview({ preview, fileName, storedPath }) {
  const src = preview || (storedPath ? storagePublicUrl(storedPath) : '');
  const showImage = preview
    ? preview.startsWith('blob:') || preview.startsWith('data:image/') || isImagePath(preview)
    : isImagePath(storedPath);
  if (showImage && src) {
    return <img src={src} alt="" className={styles.listThumb} style={{ width: 120, height: 120, objectFit: 'cover', borderRadius: 8, marginBottom: 8 }} />;
  }
  if (fileName || storedPath) {
    return <p className={styles.meta} style={{ marginBottom: 8 }}>الملف: {fileName || storedPath.split('/').pop()}</p>;
  }
  return null;
}

/** محتوى قسم «لماذا نحن» — بجانب سيو الصفحة */
export default function WhyUsContentPanel({ canEdit }) {
  const { refreshWhyUsFromAPI, applyWhyUsContent } = useAppData();
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setErr('');
    try {
      const res = await adminApi.whyUsContent();
      const cards = (res.cards || []).slice(0, 4);
      while (cards.length < 4) cards.push({ title: '', desc: '', image: '' });
      setForm({
        tag: res.tag || '',
        title: res.title || '',
        cards: cards.map((c) => ({
          title: c.title || '',
          desc: c.desc || '',
          image: c.image || '',
          image_file: null,
          image_preview: '',
          image_file_name: '',
          clear_image: false,
        })),
      });
    } catch (e) {
      setErr(extractApiErrorMessage(e, 'تعذّر تحميل محتوى لماذا نحن'));
      setForm(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const patchCard = (index, patch) => {
    setForm((f) => {
      const cards = [...(f?.cards || [])];
      cards[index] = { ...cards[index], ...patch };
      return { ...f, cards };
    });
  };

  const onImageChange = (index, e) => {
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
      const cards = [...(f?.cards || [])];
      const prev = cards[index];
      if (prev?.image_preview?.startsWith('blob:')) URL.revokeObjectURL(prev.image_preview);
      cards[index] = {
        ...prev,
        image_file: file,
        image_preview: preview,
        image_file_name: file.name,
        clear_image: false,
      };
      return { ...f, cards };
    });
  };

  const clearImage = (index) => {
    setForm((f) => {
      const cards = [...(f?.cards || [])];
      const prev = cards[index];
      if (prev?.image_preview?.startsWith('blob:')) URL.revokeObjectURL(prev.image_preview);
      cards[index] = {
        ...prev,
        image: '',
        image_file: null,
        image_preview: '',
        image_file_name: '',
        clear_image: true,
      };
      return { ...f, cards };
    });
  };

  const save = async () => {
    if (!form || !canEdit) return;
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      const hasFiles = form.cards.some((c) => c.image_file || c.clear_image);
      let res;
      if (hasFiles) {
        const fd = new FormData();
        fd.append('tag', form.tag || '');
        fd.append('title', form.title || '');
        form.cards.forEach((c, i) => {
          const n = i + 1;
          fd.append(`card_${n}_title`, c.title || '');
          fd.append(`card_${n}_desc`, c.desc || '');
          if (c.image_file) fd.append(`card_${n}_image`, c.image_file);
          if (c.clear_image) fd.append(`clear_card_${n}_image`, '1');
        });
        res = await adminApi.updateWhyUsContent(fd);
      } else {
        const payload = { tag: form.tag || '', title: form.title || '' };
        form.cards.forEach((c, i) => {
          const n = i + 1;
          payload[`card_${n}_title`] = c.title || '';
          payload[`card_${n}_desc`] = c.desc || '';
        });
        res = await adminApi.updateWhyUsContent(payload);
      }
      applyWhyUsContent(res);
      await load();
      await refreshWhyUsFromAPI();
      setMsg('تم حفظ محتوى «لماذا نحن» — حدّث الصفحة الرئيسية (F5) إن لم يظهر التغيير');
    } catch (e) {
      setErr(extractApiErrorMessage(e, 'تعذّر حفظ محتوى لماذا نحن'));
    } finally {
      setSaving(false);
    }
  };

  if (loading && !form) {
    return <p className={styles.meta}>جاري تحميل محتوى «لماذا نحن»…</p>;
  }
  if (!form) {
    return err ? <p className={styles.meta} style={{ color: '#dc2626' }}>{err}</p> : null;
  }

  return (
    <div>
      <p className={styles.meta} style={{ marginBottom: '1rem' }}>
        النصوص وصور البطاقات الأربع في قسم «لماذا نحن». ارفع صورة بدل الأيقونة الافتراضية.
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

      {form.cards.map((card, i) => (
        <div key={i} style={{ marginTop: '1.25rem', paddingTop: '1rem', borderTop: '1px solid #e5e7eb' }}>
          <h5 style={{ marginBottom: '0.75rem' }}>البطاقة {i + 1}</h5>
          <label className={styles.field}>
            <span>العنوان</span>
            <input type="text" value={card.title} disabled={!canEdit} onChange={(e) => patchCard(i, { title: e.target.value })} />
          </label>
          <label className={styles.field}>
            <span>الوصف</span>
            <textarea value={card.desc} disabled={!canEdit} rows={2} onChange={(e) => patchCard(i, { desc: e.target.value })} />
          </label>
          <div className={styles.field}>
            <span>صورة البطاقة</span>
            {!card.clear_image && (
              <CardImagePreview preview={card.image_preview} fileName={card.image_file_name} storedPath={card.image} />
            )}
            {canEdit && (
              <>
                <input type="file" accept="image/*" onChange={(e) => onImageChange(i, e)} />
                {((card.image_preview || card.image_file_name || card.image) && !card.clear_image) || card.image_file ? (
                  <button type="button" className={styles.dangerBtn} style={{ marginTop: 8 }} onClick={() => clearImage(i)}>
                    إزالة الصورة
                  </button>
                ) : null}
              </>
            )}
          </div>
        </div>
      ))}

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
