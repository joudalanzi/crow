import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useAppData } from '../context/AppDataContext';
import { adminApi, extractApiErrorMessage } from '../utils/api';
import {
  canAccessSystemInterface,
  LABEL_OVERRIDES,
  mergeSeoPagesWithInterfaces,
  SYSTEM_INTERFACES,
} from '../constants/systemInterfaces';
import HomeContentPanel from '../components/HomeContentPanel';
import AboutContentPanel from '../components/AboutContentPanel';
import WhyUsContentPanel from '../components/WhyUsContentPanel';
import ContactContentPanel from '../components/ContactContentPanel';
import BlogSectionPanel from '../components/BlogSectionPanel';
import ServicesSectionPanel from '../components/ServicesSectionPanel';
import SocialMediaContentPanel from '../components/SocialMediaContentPanel';
import styles from './AdminDashboard.module.css';

const CONTENT_PAGE_KEYS = new Set(['home', 'about', 'why-us', 'contact', 'blog', 'services', 'social-media']);
const CONTENT_ONLY_KEYS = new Set(['social-media']);

const CONTENT_PANEL_LABELS = {
  home: 'محتوى الواجهة',
  about: 'محتوى من نحن',
  'why-us': 'محتوى لماذا نحن',
  contact: 'محتوى تواصل معنا',
  blog: 'محتوى المدونة',
  services: 'محتوى الخدمات',
  'social-media': 'المحتوى',
};

function canEditSeo(hasPermission, pageKey) {
  if (pageKey === 'social-media') return false;
  if (pageKey === 'blog') return hasPermission('blog.edit');
  if (pageKey === 'services') return hasPermission('services.edit');
  return hasPermission('seo.edit');
}

function canEditContent(hasPermission, pageKey) {
  if (pageKey === 'social-media') return hasPermission('seo.edit');
  if (pageKey === 'blog') return hasPermission('blog.edit');
  if (pageKey === 'services') return hasPermission('services.edit');
  return hasPermission('seo.edit');
}

function InterfacePicker({ interfaces, hasPermission, onPick }) {
  return (
    <div className={styles.interfacePickerGrid}>
      {interfaces.map((p) => {
        const canEdit = canEditContent(hasPermission, p.page_key) || canEditSeo(hasPermission, p.page_key);
        return (
          <button
            key={p.page_key}
            type="button"
            className={styles.interfaceCard}
            onClick={() => onPick(p.page_key)}
          >
            <span className={styles.interfaceCardTitle}>{p.label}</span>
            <span className={styles.interfaceCardPath}>{p.path}</span>
            {(p.hint || p.resolved_title || p.title || p.summary) && (
              <span className={styles.interfaceCardHint}>
                {p.hint || p.resolved_title || p.title || p.summary}
              </span>
            )}
            <span className={styles.interfaceCardAction}>{canEdit ? 'فتح للتعديل ←' : 'عرض ←'}</span>
          </button>
        );
      })}
    </div>
  );
}

function SeoEditForm({ form, canEdit, saving, onChange, onSave, onClose }) {
  return (
    <>
      <p className={styles.meta}>مسار الصفحة: <code>{form.path}</code></p>
      <p className={styles.meta}>الرابط الكانونيكي (تلقائي): {form.canonical_url}</p>

      <label className={styles.field}>
        <span>عنوان الصفحة (Title)</span>
        <input type="text" value={form.title} disabled={!canEdit} onChange={(e) => onChange({ title: e.target.value })} />
      </label>
      <label className={styles.field}>
        <span>الوصف (Description)</span>
        <textarea value={form.description} disabled={!canEdit} rows={4} onChange={(e) => onChange({ description: e.target.value })} />
      </label>
      <label className={styles.field}>
        <span>الكلمات المفتاحية</span>
        <input type="text" value={form.keywords} disabled={!canEdit} onChange={(e) => onChange({ keywords: e.target.value })} />
      </label>
      <div className={styles.formActions}>
        {canEdit && (
          <button type="button" className={styles.submitBtn} onClick={onSave} disabled={saving}>
            {saving ? 'جاري الحفظ…' : 'حفظ'}
          </button>
        )}
        <button type="button" className={styles.secondaryBtn} onClick={onClose}>{canEdit ? 'إلغاء' : 'رجوع'}</button>
      </div>
    </>
  );
}

function ContentPanel({ pageKey, canEdit }) {
  switch (pageKey) {
    case 'home':
      return <HomeContentPanel canEdit={canEdit} />;
    case 'about':
      return <AboutContentPanel canEdit={canEdit} />;
    case 'why-us':
      return <WhyUsContentPanel canEdit={canEdit} />;
    case 'contact':
      return <ContactContentPanel canEdit={canEdit} />;
    case 'blog':
      return <BlogSectionPanel canEdit={canEdit} />;
    case 'services':
      return <ServicesSectionPanel canEdit={canEdit} />;
    case 'social-media':
      return <SocialMediaContentPanel canEdit={canEdit} />;
    default:
      return null;
  }
}

/** واجهات النظام — اختيار الواجهة ثم التعديل */
export default function SeoTab() {
  const { hasPermission } = useAuth();
  const { refreshSeoFromAPI } = useAppData();
  const [searchParams, setSearchParams] = useSearchParams();
  const interfaceKey = searchParams.get('interface');

  const [pages, setPages] = useState([]);
  const [pagesLoading, setPagesLoading] = useState(false);
  const [interfaceLoading, setInterfaceLoading] = useState(false);
  const [form, setForm] = useState(null);
  const [editPanel, setEditPanel] = useState('seo');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const visibleInterfaces = useMemo(
    () => mergeSeoPagesWithInterfaces(pages, hasPermission),
    [pages, hasPermission],
  );

  const loadPages = useCallback(async () => {
    setPagesLoading(true);
    try {
      const res = await adminApi.seoPages();
      setPages(Array.isArray(res?.data) ? res.data : []);
    } catch (e) {
      setErr(extractApiErrorMessage(e, 'تعذّر تحميل بيانات السيو'));
    } finally {
      setPagesLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPages();
  }, [loadPages]);

  const loadInterfaceForm = useCallback(async (pageKey) => {
    if (!canAccessSystemInterface(hasPermission, pageKey)) {
      setErr('لا تملك صلاحية فتح هذه الواجهة');
      setForm(null);
      setInterfaceLoading(false);
      return;
    }
    setInterfaceLoading(true);
    setMsg('');
    setErr('');
    setEditPanel(CONTENT_ONLY_KEYS.has(pageKey) ? 'content' : 'seo');

    const def = SYSTEM_INTERFACES.find((i) => i.key === pageKey);
    if (pageKey === 'social-media') {
      setForm({
        page_key: 'social-media',
        label: def?.label || 'حسابات السوشل ميديا',
        path: def?.path || 'الفوتر',
      });
      setInterfaceLoading(false);
      return;
    }

    try {
      const res = await adminApi.seoPage(pageKey);
      setForm({
        page_key: res.page_key,
        label: LABEL_OVERRIDES[pageKey] || res.label,
        path: res.path,
        canonical_url: res.canonical_url,
        title: res.title || '',
        description: res.description || '',
        keywords: res.keywords || '',
      });
    } catch (e) {
      setErr(extractApiErrorMessage(e, 'تعذّر تحميل بيانات الواجهة'));
      setForm(null);
    } finally {
      setInterfaceLoading(false);
    }
  }, [hasPermission]);

  useEffect(() => {
    if (!interfaceKey) {
      setForm(null);
      setInterfaceLoading(false);
      return;
    }
    loadInterfaceForm(interfaceKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- فقط عند تغيير الواجهة المختارة
  }, [interfaceKey]);

  const pickInterface = (pageKey) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('tab', 'seo');
      next.set('interface', pageKey);
      return next;
    }, { replace: true });
  };

  const closeForm = () => {
    setForm(null);
    setMsg('');
    setErr('');
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('tab', 'seo');
      next.delete('interface');
      return next;
    }, { replace: true });
  };

  const patchForm = (patch) => setForm((f) => ({ ...f, ...patch }));

  const save = async () => {
    if (!form || !canEditSeo(hasPermission, form.page_key)) return;
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      await adminApi.updateSeo(form.page_key, {
        title: form.title || null,
        description: form.description || null,
        keywords: form.keywords || null,
      });
      await loadPages();
      await refreshSeoFromAPI();
      setMsg('تم حفظ إعدادات السيو بنجاح');
    } catch (e) {
      setErr(extractApiErrorMessage(e, 'تعذّر حفظ إعدادات السيو'));
    } finally {
      setSaving(false);
    }
  };

  const activeKey = form?.page_key;
  const hasContentPanel = CONTENT_PAGE_KEYS.has(activeKey);
  const hasSeoPanel = activeKey && !CONTENT_ONLY_KEYS.has(activeKey);
  const isContentPanel = hasContentPanel && editPanel === 'content';
  const seoCanEdit = canEditSeo(hasPermission, activeKey);
  const contentCanEdit = canEditContent(hasPermission, activeKey);

  if (interfaceLoading && interfaceKey && !form) {
    return (
      <section className={styles.section}>
        <h3 className={styles.sectionTitle}>واجهات النظام</h3>
        <p className={styles.meta}>جاري فتح الواجهة…</p>
      </section>
    );
  }

  return (
    <section className={styles.section}>
      <h3 className={styles.sectionTitle}>واجهات النظام</h3>
      <p className={styles.meta} style={{ marginBottom: '1rem' }}>
        إدارة محتوى وسيو كل أقسام الموقع. إضافة المقالات والفعاليات الفردية من تبويب «إدارة المدونة» و«إدارة الفعاليات والخدمات».
        {pagesLoading ? ' · جاري تحديث بيانات السيو…' : ''}
      </p>
      {err ? <p className={styles.meta} style={{ color: '#dc2626' }}>{err}</p> : null}
      {msg ? <p className={styles.meta} style={{ color: '#059669' }}>{msg}</p> : null}

      {!form ? (
        <>
          <p className={styles.interfacePickerLead}>اختر الواجهة التي تريد تعديلها:</p>
          <InterfacePicker
            interfaces={visibleInterfaces}
            hasPermission={hasPermission}
            onPick={pickInterface}
          />
        </>
      ) : (
        <div className={styles.formCard}>
          <h4>{form.label}</h4>

          {hasContentPanel && hasSeoPanel && (
            <div className={styles.formActions} style={{ marginBottom: '1rem', justifyContent: 'flex-start', gap: 8 }}>
              <button
                type="button"
                className={editPanel === 'seo' ? styles.submitBtn : styles.secondaryBtn}
                onClick={() => { setEditPanel('seo'); setMsg(''); setErr(''); }}
              >
                SEO
              </button>
              <button
                type="button"
                className={editPanel === 'content' ? styles.submitBtn : styles.secondaryBtn}
                onClick={() => { setEditPanel('content'); setMsg(''); setErr(''); }}
              >
                {CONTENT_PANEL_LABELS[activeKey] || 'المحتوى'}
              </button>
            </div>
          )}

          {isContentPanel ? (
            <>
              <ContentPanel pageKey={activeKey} canEdit={contentCanEdit} />
              <div className={styles.formActions}>
                <button type="button" className={styles.secondaryBtn} onClick={closeForm}>رجوع</button>
              </div>
            </>
          ) : hasSeoPanel ? (
            <SeoEditForm
              form={form}
              canEdit={seoCanEdit}
              saving={saving}
              onChange={patchForm}
              onSave={save}
              onClose={closeForm}
            />
          ) : null}
        </div>
      )}
    </section>
  );
}
