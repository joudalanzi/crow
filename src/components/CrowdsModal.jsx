import React, { useEffect, useMemo, useRef, useState } from 'react';
import styles from './CrowdsModal.module.css';
import { adminApi, getToken, API_BASE } from '../utils/api';

function isoDate(d) {
  // yyyy-mm-dd
  const x = new Date(d);
  if (Number.isNaN(x.getTime())) return '';
  const y = x.getFullYear();
  const m = String(x.getMonth() + 1).padStart(2, '0');
  const dd = String(x.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}

function isoTime(d) {
  // HH:MM
  const x = new Date(d);
  if (Number.isNaN(x.getTime())) return '';
  const hh = String(x.getHours()).padStart(2, '0');
  const mm = String(x.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function asDateTime(dateStr, timeStr) {
  const d = String(dateStr || '').trim();
  const t = String(timeStr || '').trim() || '00:00';
  if (!d) return '';
  return `${d} ${t}`;
}

const emptyRow = () => ({
  full_name: '',
  phone: '',
  email: '',
  remind: true,
  entry_date: isoDate(Date.now()),
  qr_starts_date: isoDate(Date.now()),
  qr_starts_time: '18:00',
  entry_time: '18:00',
  expires_date: isoDate(Date.now() + 24 * 60 * 60 * 1000),
  expires_time: '18:00',
  unlimited_scans: false,
  max_scans: 1,
});

export default function CrowdsModal({ bookingId, bookingName, onClose }) {
  const fileRef = useRef(null);
  const logoRef = useRef(null);
  const photoRef = useRef(null);
  const [invitationMessage, setInvitationMessage] = useState('');
  const [eventDate, setEventDate] = useState(isoDate(Date.now()));
  const [qrStartsTime, setQrStartsTime] = useState('18:00');
  const [pendingExcelFile, setPendingExcelFile] = useState(null);
  const [rows, setRows] = useState(() => [emptyRow(), emptyRow(), emptyRow()]);
  const [sendEmail, setSendEmail] = useState(false);
  const [sendSms, setSendSms] = useState(true);
  const [busy, setBusy] = useState(false);
  const [lastCreated, setLastCreated] = useState([]);
  const [existingInvites, setExistingInvites] = useState([]);
  const [error, setError] = useState('');
  const [logos, setLogos] = useState([]);
  const [photos, setPhotos] = useState([]);
  const [newLogoTitle, setNewLogoTitle] = useState('');
  const [newPhotoTitle, setNewPhotoTitle] = useState('');
  const [companyPhone, setCompanyPhone] = useState('');
  const [companyPhoneSaved, setCompanyPhoneSaved] = useState('');
  const [companyContactLabel, setCompanyContactLabel] = useState('للتواصل');
  const [companyContactLabelSaved, setCompanyContactLabelSaved] = useState('للتواصل');
  const [companyContactEmail, setCompanyContactEmail] = useState('');
  const [companyContactEmailSaved, setCompanyContactEmailSaved] = useState('');
  const [companyAccounts, setCompanyAccounts] = useState('');
  const [companyAccountsSaved, setCompanyAccountsSaved] = useState('');

  // ─── Reminders ───────────────────────────────────────────
  const [reminders, setReminders] = useState([]);
  const [reminderTargetsById, setReminderTargetsById] = useState(() => ({}));
  const [reminderTargetsLoading, setReminderTargetsLoading] = useState(() => new Set());
  const [reminderTargetsModalId, setReminderTargetsModalId] = useState(null);
  const [reminderTargetsSearch, setReminderTargetsSearch] = useState('');
  const [remSendDate, setRemSendDate] = useState(isoDate(Date.now()));
  const [remSendTime, setRemSendTime] = useState('18:00');
  const [remSubject, setRemSubject] = useState('تذكير بالدعوة');
  const [remMessage, setRemMessage] = useState('');
  const [remAudience, setRemAudience] = useState('all_with_email'); // all_with_email | selected
  const [remSelectedIds, setRemSelectedIds] = useState(() => new Set());
  const [remCreateWithInvites, setRemCreateWithInvites] = useState(false);
  const [remEnabledForBatch, setRemEnabledForBatch] = useState(false);
  const rowsTableRef = useRef(null);

  // ─── Bulk apply (copy field to all rows) ─────────────────
  const [bulkApplyPrompt, setBulkApplyPrompt] = useState(null); // { key, value, label }
  const lastBulkOfferRef = useRef('');

  const authHeaders = () => {
    const t = getToken();
    if (!t?.token) return null;
    return {
      Authorization: `Bearer ${t.token}`,
      'X-Guard': t.guard || 'employess',
    };
  };

  const peoplePayload = useMemo(() => {
    return (rows || [])
      .map((r) => ({
        full_name: String(r.full_name || '').trim(),
        phone: String(r.phone || '').trim() || null,
        email: String(r.email || '').trim() || null,
        qr_starts_at: asDateTime(r.qr_starts_date, r.qr_starts_time),
        entry_at: asDateTime(r.entry_date, r.entry_time),
        expires_at: asDateTime(r.expires_date, r.expires_time),
        unlimited_scans: Boolean(r.unlimited_scans),
        max_scans: r.unlimited_scans ? null : Number(r.max_scans || 1),
      }))
      .filter((p) => p.full_name || p.phone || p.email);
  }, [rows]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await adminApi.crowdsSettings(bookingId);
        const v = String(res?.invitation_contact_value || res?.invitation_company_phone || '');
        const label = String(res?.invitation_contact_label || 'للتواصل');
        const email = String(res?.invitation_contact_email || '');
        const accounts = String(res?.invitation_contact_accounts || '');
        if (!cancelled) {
          setCompanyPhone(v);
          setCompanyPhoneSaved(v);
          setCompanyContactLabel(label);
          setCompanyContactLabelSaved(label);
          setCompanyContactEmail(email);
          setCompanyContactEmailSaved(email);
          setCompanyAccounts(accounts);
          setCompanyAccountsSaved(accounts);
        }
      } catch {
        if (!cancelled) {
          setCompanyPhone('');
          setCompanyPhoneSaved('');
          setCompanyContactLabel('للتواصل');
          setCompanyContactLabelSaved('للتواصل');
          setCompanyContactEmail('');
          setCompanyContactEmailSaved('');
          setCompanyAccounts('');
          setCompanyAccountsSaved('');
        }
      }
    })();
    return () => { cancelled = true; };
  }, [bookingId]);

  const refreshReminders = async () => {
    const res = await adminApi.crowdsReminders(bookingId);
    setReminders(res?.data || []);
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await adminApi.crowdsReminders(bookingId);
        if (!cancelled) setReminders(res?.data || []);
      } catch {
        if (!cancelled) setReminders([]);
      }
    })();
    return () => { cancelled = true; };
  }, [bookingId]);

  const toggleSelectedInvite = (id) => {
    const n = Number(id);
    if (!Number.isFinite(n)) return;
    setRemSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(n)) next.delete(n);
      else next.add(n);
      return next;
    });
  };

  const selectAllInvitesWithEmail = () => {
    const ids = (existingInvites || [])
      .filter((x) => x && x.email)
      .map((x) => Number(x.id))
      .filter((x) => Number.isFinite(x));
    setRemSelectedIds(new Set(ids));
  };

  const clearSelectedInvites = () => setRemSelectedIds(new Set());

  const remindSelectAll = () => {
    setRows((prev) => prev.map((r) => ({ ...r, remind: Boolean(String(r?.email || '').trim()) })));
  };

  const remindClearAll = () => {
    setRows((prev) => prev.map((r) => ({ ...r, remind: false })));
  };

  const scrollToInviteSelection = () => {
    // Selection is always in the top "creating invites" table
    rowsTableRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  };

  const createReminder = async () => {
    setBusy(true);
    setError('');
    try {
      const sendAt = asDateTime(remSendDate, remSendTime);
      const payload = {
        send_at: sendAt,
        subject: remSubject.trim() || null,
        message: remMessage.trim() || null,
        audience: remAudience,
        invitation_ids: remAudience === 'selected' ? Array.from(remSelectedIds) : undefined,
      };
      await adminApi.createCrowdsReminder(bookingId, payload);
      await refreshReminders();
      if (remAudience === 'selected') clearSelectedInvites();
    } catch (e) {
      const msg = e?.data?.message || 'فشل إنشاء التذكير.';
      const errs = e?.data?.errors;
      if (errs && typeof errs === 'object') {
        const firstKey = Object.keys(errs)[0];
        const first = firstKey ? errs[firstKey] : null;
        const details = Array.isArray(first) ? first[0] : (typeof first === 'string' ? first : '');
        setError(details ? `${msg} — ${details}` : msg);
      } else {
        setError(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  const deleteReminder = async (id) => {
    if (!id) return;
    setBusy(true);
    setError('');
    try {
      await adminApi.deleteCrowdsReminder(bookingId, id);
      await refreshReminders();
    } catch (e) {
      setError(e?.data?.message || 'فشل حذف التذكير.');
    } finally {
      setBusy(false);
    }
  };

  const openReminderTargets = async (reminderId) => {
    const id = Number(reminderId);
    if (!Number.isFinite(id)) return;

    setReminderTargetsModalId(id);

    if (reminderTargetsById[id]) return;

    setReminderTargetsLoading((prev) => new Set(prev).add(id));
    try {
      const res = await adminApi.crowdsReminderTargets(bookingId, id);
      setReminderTargetsById((prev) => ({ ...prev, [id]: res?.data || [] }));
    } catch (e) {
      setError(e?.data?.message || 'فشل جلب المستهدفين.');
    } finally {
      setReminderTargetsLoading((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const closeReminderTargets = () => {
    setReminderTargetsModalId(null);
    setReminderTargetsSearch('');
  };

  const statusLabel = (s) => {
    const v = String(s || '').toLowerCase();
    if (v === 'sent') return 'تم الإرسال';
    if (v === 'failed') return 'فشل';
    return 'قيد الانتظار';
  };

  const statusPillStyle = (s) => {
    const v = String(s || '').toLowerCase();
    if (v === 'sent') return { background: 'rgba(16,185,129,0.16)', border: '1px solid rgba(16,185,129,0.35)', color: '#10b981' };
    if (v === 'failed') return { background: 'rgba(239,68,68,0.16)', border: '1px solid rgba(239,68,68,0.35)', color: '#ef4444' };
    return { background: 'rgba(59,130,246,0.14)', border: '1px solid rgba(59,130,246,0.3)', color: '#60a5fa' };
  };

  const saveCompanyPhone = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await adminApi.updateCrowdsSettings(bookingId, {
        invitation_contact_label: companyContactLabel.trim() || 'للتواصل',
        invitation_contact_value: companyPhone.trim() || null,
        invitation_contact_email: companyContactEmail.trim() || null,
        invitation_contact_accounts: companyAccounts.trim() || null,
      });
      const v = String(res?.invitation_contact_value || res?.invitation_company_phone || '');
      const label = String(res?.invitation_contact_label || 'للتواصل');
      const email = String(res?.invitation_contact_email || '');
      const accounts = String(res?.invitation_contact_accounts || '');
      setCompanyPhone(v);
      setCompanyPhoneSaved(v);
      setCompanyContactLabel(label);
      setCompanyContactLabelSaved(label);
      setCompanyContactEmail(email);
      setCompanyContactEmailSaved(email);
      setCompanyAccounts(accounts);
      setCompanyAccountsSaved(accounts);
    } catch (e) {
      const msg = e?.data?.message || 'فشل حفظ رقم الشركة.';
      const errs = e?.data?.errors;
      if (errs && typeof errs === 'object') {
        const firstKey = Object.keys(errs)[0];
        const first = firstKey ? errs[firstKey] : null;
        const details = Array.isArray(first) ? first[0] : (typeof first === 'string' ? first : '');
        setError(details ? `${msg} — ${details}` : msg);
      } else {
        setError(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await adminApi.crowdsLogos(bookingId);
        if (!cancelled) setLogos(res?.data || []);
      } catch {
        if (!cancelled) setLogos([]);
      }
    })();
    return () => { cancelled = true; };
  }, [bookingId]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await adminApi.crowdsPhotos(bookingId);
        if (!cancelled) setPhotos(res?.data || []);
      } catch {
        if (!cancelled) setPhotos([]);
      }
    })();
    return () => { cancelled = true; };
  }, [bookingId]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await adminApi.crowdsList(bookingId, 1, 500);
        const list = Array.isArray(res?.data) ? res.data : [];
        if (!cancelled) setExistingInvites(list);
      } catch {
        if (!cancelled) setExistingInvites([]);
      }
    })();
    return () => { cancelled = true; };
  }, [bookingId]);

  const addRow = () => setRows((prev) => [...prev, emptyRow()]);
  const delRow = (idx) => setRows((prev) => prev.filter((_, i) => i !== idx));

  const setCell = (idx, key, value) => {
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, [key]: value } : r)));
  };

  const offerApplyAll = (idx, key, value, label) => {
    if (busy) return;
    if ((rows || []).length < 2) return;
    if (idx !== 0) return; // only offer from first row (مثل ما طلبت)
    const v = String(value ?? '').trim();
    if (!v) return;
    if (bulkApplyPrompt) return;

    const token = `${key}:${v}`;
    if (lastBulkOfferRef.current === token) return;
    lastBulkOfferRef.current = token;
    setBulkApplyPrompt({ key, value, label: label || key });
  };

  const applyToAllRows = (key, value) => {
    setRows((prev) => (prev || []).map((r) => ({ ...r, [key]: value })));
  };

  const exportCsv = async () => {
    try {
      setError('');
      const auth = authHeaders();
      if (!auth) throw new Error('no_auth');
      const res = await fetch(`${API_BASE}/admin/bookings/${bookingId}/crowds/export`, {
        headers: { Accept: 'text/csv', ...auth },
      });
      if (!res.ok) throw new Error('export_failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `crowds_booking_${bookingId}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch {
      setError('تعذر تنزيل الملف. تأكد أنك مسجّل دخول ثم أعد المحاولة.');
    }
  };

  const exportHtml = async () => {
    try {
      setError('');
      const auth = authHeaders();
      if (!auth) throw new Error('no_auth');
      const res = await fetch(`${API_BASE}/admin/bookings/${bookingId}/crowds/export-html`, {
        headers: { Accept: 'text/html', ...auth },
      });
      if (!res.ok) throw new Error('export_failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `invitations_booking_${bookingId}.html`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch {
      setError('تعذر تنزيل ملف HTML. تأكد أنك مسجّل دخول ثم أعد المحاولة.');
    }
  };

  const submitManual = async () => {
    setBusy(true);
    setError('');
    setLastCreated([]);
    try {
      // إذا تم رفع Excel وتمت قراءته إلى الجدول: نفّذ الاستيراد (حفظ + توليد + إرسال)
      if (pendingExcelFile) {
        const res = await adminApi.importCrowds(bookingId, pendingExcelFile, {
          send_email: sendEmail,
          send_sms: sendSms,
          invitation_message: invitationMessage || null,
          qr_starts_at: asDateTime(eventDate, qrStartsTime) || null,
        });
        const created = res?.data || [];
        setLastCreated(created);

        // Create reminder "with the same action" for the newly created invites only
        if (remEnabledForBatch) {
          const payloadRows = (rows || []).filter((r) => {
            const full = String(r?.full_name || '').trim();
            const phone = String(r?.phone || '').trim();
            const email = String(r?.email || '').trim();
            return full || phone || email;
          });
          const selectedMask = payloadRows.map((r) => Boolean(r?.remind));

          const ids = (created || [])
            .filter((x, i) => selectedMask[i])
            .filter((x) => x && x.email)
            .map((x) => Number(x.id))
            .filter((x) => Number.isFinite(x));
          if (ids.length) {
            await adminApi.createCrowdsReminder(bookingId, {
              send_at: asDateTime(remSendDate, remSendTime),
              subject: remSubject.trim() || null,
              message: remMessage.trim() || null,
              audience: 'selected',
              invitation_ids: ids,
            });
            await refreshReminders();
          }
        }
        await exportCsv();
        return;
      }
      if (peoplePayload.length === 0) {
        setError('أضف صفاً واحداً على الأقل (الاسم مطلوب).');
        return;
      }
      const hasBad = peoplePayload.some((p) => !p.full_name);
      if (hasBad) {
        setError('الاسم الشخص مطلوب لكل صف.');
        return;
      }
      const res = await adminApi.createCrowds(bookingId, peoplePayload, {
        send_email: sendEmail,
        send_sms: sendSms,
        invitation_message: invitationMessage || null,
        qr_starts_at: asDateTime(eventDate, qrStartsTime) || null,
      });
      const created = res?.data || [];
      setLastCreated(created);

      if (remEnabledForBatch) {
        const payloadRows = (rows || []).filter((r) => {
          const full = String(r?.full_name || '').trim();
          const phone = String(r?.phone || '').trim();
          const email = String(r?.email || '').trim();
          return full || phone || email;
        });
        const selectedMask = payloadRows.map((r) => Boolean(r?.remind));

        const ids = (created || [])
          .filter((x, i) => selectedMask[i])
          .filter((x) => x && x.email)
          .map((x) => Number(x.id))
          .filter((x) => Number.isFinite(x));
        if (ids.length) {
          await adminApi.createCrowdsReminder(bookingId, {
            send_at: asDateTime(remSendDate, remSendTime),
            subject: remSubject.trim() || null,
            message: remMessage.trim() || null,
            audience: 'selected',
            invitation_ids: ids,
          });
          await refreshReminders();
        }
      }

      // بعد الإرسال/التوليد: نزّل ملف الدعوات مباشرة
      await exportCsv();
    } catch (e) {
      const msg = e?.data?.message || 'فشل إنشاء الحشود.';
      setError(msg);
    } finally {
      setBusy(false);
    }
  };

  const parseExcelToRows = async (file) => {
    if (!file) return;
    setBusy(true);
    setError('');
    setLastCreated([]);
    try {
      const res = await adminApi.parseCrowdsExcel(bookingId, file);
      const errs = Array.isArray(res?.errors) ? res.errors : [];
      if (errs.length) {
        const head = errs.slice(0, 8).map((x) => `صف ${x.row}: ${x.message}`).join(' | ');
        setError(`يوجد أخطاء في الملف: ${head}${errs.length > 8 ? ` ... (+${errs.length - 8})` : ''}`);
      }
      const people = Array.isArray(res?.people) ? res.people : [];
      if (!people.length) {
        setError((prev) => prev || 'لم يتم العثور على صفوف بيانات قابلة للقراءة.');
        return;
      }
      setRows(people.map((p) => ({
        full_name: p.full_name || '',
        phone: p.phone || '',
        email: p.email || '',
        entry_date: p.entry_date || isoDate(Date.now()),
        qr_starts_date: p.qr_starts_date || isoDate(Date.now()),
        qr_starts_time: p.qr_starts_time || '18:00',
        entry_time: p.entry_time || '18:00',
        expires_date: p.expires_date || isoDate(Date.now() + 24 * 60 * 60 * 1000),
        expires_time: p.expires_time || '18:00',
        unlimited_scans: Boolean(p.unlimited_scans),
        max_scans: p.max_scans == null ? 1 : Number(p.max_scans),
      })));
      setPendingExcelFile(file);
    } catch (e) {
      const msg = e?.data?.message || 'فشل قراءة ملف Excel.';
      const details = e?.data?.errors ? JSON.stringify(e.data.errors) : '';
      setError(details ? `${msg} — ${details}` : msg);
    } finally {
      setBusy(false);
    }
  };

  const uploadLogo = async (file) => {
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      await adminApi.uploadCrowdsLogo(bookingId, file, { title: newLogoTitle.trim() || undefined });
      setNewLogoTitle('');
      const res = await adminApi.crowdsLogos(bookingId);
      setLogos(res?.data || []);
    } catch (e) {
      const msg = e?.data?.message || 'فشل رفع الشعار.';
      const errs = e?.data?.errors;
      if (errs && typeof errs === 'object') {
        const firstKey = Object.keys(errs)[0];
        const first = firstKey ? errs[firstKey] : null;
        const details = Array.isArray(first) ? first[0] : (typeof first === 'string' ? first : '');
        setError(details ? `${msg} — ${details}` : msg);
      } else {
        setError(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  const deleteLogo = async (logoId) => {
    if (!logoId) return;
    setBusy(true);
    setError('');
    try {
      await adminApi.deleteCrowdsLogo(bookingId, logoId);
      const res = await adminApi.crowdsLogos(bookingId);
      setLogos(res?.data || []);
    } catch (e) {
      setError(e?.data?.message || 'فشل حذف الشعار.');
    } finally {
      setBusy(false);
    }
  };

  const uploadPhoto = async (file) => {
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      await adminApi.uploadCrowdsPhoto(bookingId, file, { title: newPhotoTitle.trim() || undefined });
      setNewPhotoTitle('');
      const res = await adminApi.crowdsPhotos(bookingId);
      setPhotos(res?.data || []);
    } catch (e) {
      const msg = e?.data?.message || 'فشل رفع الصورة.';
      const errs = e?.data?.errors;
      if (errs && typeof errs === 'object') {
        const firstKey = Object.keys(errs)[0];
        const first = firstKey ? errs[firstKey] : null;
        const details = Array.isArray(first) ? first[0] : (typeof first === 'string' ? first : '');
        setError(details ? `${msg} — ${details}` : msg);
      } else {
        setError(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  const deletePhoto = async (photoId) => {
    if (!photoId) return;
    setBusy(true);
    setError('');
    try {
      await adminApi.deleteCrowdsPhoto(bookingId, photoId);
      const res = await adminApi.crowdsPhotos(bookingId);
      setPhotos(res?.data || []);
    } catch (e) {
      setError(e?.data?.message || 'فشل حذف الصورة.');
    } finally {
      setBusy(false);
    }
  };

  const onPickFile = (e) => {
    const f = e.target.files?.[0];
    if (f) parseExcelToRows(f);
    e.target.value = '';
  };

  const onPickLogo = (e) => {
    const f = e.target.files?.[0];
    if (f) uploadLogo(f);
    e.target.value = '';
  };

  const onPickPhoto = (e) => {
    const f = e.target.files?.[0];
    if (f) uploadPhoto(f);
    e.target.value = '';
  };

  return (
    <div className={styles.overlay} role="dialog" aria-modal="true" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className={styles.modal} dir="rtl">
        <div className={styles.header}>
          <div>
            <h3 className={styles.title}>إضافة حشود</h3>
            <p className={styles.subtitle}>
              المشروع: <b>{bookingName || '—'}</b> — id: <b>{bookingId}</b>
            </p>
          </div>
          <div className={styles.headerActions}>
            <button type="button" className={styles.closeBtn} onClick={onClose}>إغلاق</button>
          </div>
        </div>

        <div className={styles.dropZone} style={{ marginTop: 12 }}>
          <p className={styles.dropTitle} style={{ marginBottom: 6 }}>رسالة الدعوة (تظهر في ملف الدعوات فوق QR)</p>
          <input
            className={styles.input}
            value={invitationMessage}
            onChange={(e) => setInvitationMessage(e.target.value)}
            placeholder="مثال: أهلاً بك، ننتظرك في الفعالية"
          />
          <div className={styles.row} style={{ marginTop: 10, justifyContent: 'space-between' }}>
            <div style={{ flex: 1 }}>
              <p className={styles.dropTitle} style={{ marginBottom: 6 }}>رقم الشركة للتواصل (يظهر في ملف الدعوات)</p>
              <input
                className={`${styles.input} ${styles.smallInput}`}
                value={companyContactLabel}
                onChange={(e) => setCompanyContactLabel(e.target.value)}
                placeholder="مثال: للتواصل / واتساب / استفسار"
                disabled={busy}
                style={{ marginBottom: 8 }}
              />
              <input
                className={styles.input}
                value={companyPhone}
                onChange={(e) => setCompanyPhone(e.target.value)}
                placeholder="مثال: 055xxxxxxxx"
                disabled={busy}
              />
              {(companyPhoneSaved !== String(companyPhone || '') ||
                companyContactLabelSaved !== String(companyContactLabel || '') ||
                companyContactEmailSaved !== String(companyContactEmail || '') ||
                companyAccountsSaved !== String(companyAccounts || '')
              ) && (
                <div className={styles.hint} style={{ marginTop: 6 }}>
                  يوجد تغييرات غير محفوظة.
                </div>
              )}
            </div>
            <div className={styles.row} style={{ marginTop: 24 }}>
              <button
                type="button"
                className={`${styles.btn} ${styles.btnSecondary}`}
                onClick={saveCompanyPhone}
                disabled={
                  busy || (
                    companyPhoneSaved === String(companyPhone || '') &&
                    companyContactLabelSaved === String(companyContactLabel || '') &&
                    companyContactEmailSaved === String(companyContactEmail || '') &&
                    companyAccountsSaved === String(companyAccounts || '')
                  )
                }
              >
                حفظ بيانات التواصل
              </button>
            </div>
          </div>
          <div className={styles.row} style={{ marginTop: 10 }}>
            <div style={{ flex: 1 }}>
              <p className={styles.dropTitle} style={{ marginBottom: 6 }}>إيميل للتواصل (اختياري)</p>
              <input
                className={styles.input}
                value={companyContactEmail}
                onChange={(e) => setCompanyContactEmail(e.target.value)}
                placeholder="example@domain.com"
                disabled={busy}
              />
            </div>
          </div>
          <div className={styles.row} style={{ marginTop: 10 }}>
            <div style={{ flex: 1 }}>
              <p className={styles.dropTitle} style={{ marginBottom: 6 }}>حسابات (اختياري) — كل سطر حساب</p>
              <textarea
                className={styles.input}
                value={companyAccounts}
                onChange={(e) => setCompanyAccounts(e.target.value)}
                placeholder={"Instagram: @yourname\nSnap: @yourname\nX: @yourname"}
                disabled={busy}
                rows={3}
                style={{ resize: 'vertical' }}
              />
            </div>
          </div>
          <div className={styles.hint} style={{ marginTop: 6 }}>
            هذه رسالة عامة للمشروع: سيتم وضعها تلقائياً لكل الدعوات التي تنشئينها الآن (وستظهر في التصدير HTML).
          </div>
        </div>

        {/* بداية السماح بالمسح أصبحت داخل الجدول بجانب وقت الدخول */}

        <div className={styles.dropZone} onDragOver={(e) => e.preventDefault()} onDrop={(e) => {
          e.preventDefault();
          const f = e.dataTransfer.files?.[0];
          if (f) parseExcelToRows(f);
        }}>
          <p className={styles.dropTitle}>اسحب ملف Excel هنا أو اضغط للرفع</p>
          <p className={styles.dropHint}>يُقرأ تلقائيًا: الاسم، رقم الجوال، الإيميل، تاريخ/وقت الدخول، تاريخ/وقت انتهاء الباركود.</p>
          <div className={styles.row}>
            <button type="button" className={`${styles.btn} ${styles.btnSecondary}`} onClick={() => fileRef.current?.click()} disabled={busy}>
              رفع ملف
            </button>
            <button type="button" className={`${styles.btn} ${styles.btnSecondary}`} onClick={exportHtml} disabled={busy}>
              تحميل الدعوات (HTML)
            </button>
            <div className={styles.checkboxes}>
              <label><input type="checkbox" checked={sendSms} onChange={(e) => setSendSms(e.target.checked)} /> رسالة نصية (SMS)</label>
              <label><input type="checkbox" checked={sendEmail} onChange={(e) => setSendEmail(e.target.checked)} /> إيميل</label>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls"
              style={{ display: 'none' }}
              onChange={onPickFile}
            />
          </div>
        </div>

        <div className={styles.logosWrap}>
          <div className={styles.row} style={{ marginTop: 0, justifyContent: 'space-between' }}>
            <h4 className={styles.logosTitle}>الشعارات/الصور التي تظهر في ملف الدعوات (يمكن أكثر من واحد)</h4>
            <div className={styles.row} style={{ marginTop: 0 }}>
              <input
                className={`${styles.input} ${styles.smallInput}`}
                value={newLogoTitle}
                onChange={(e) => setNewLogoTitle(e.target.value)}
                placeholder="نص يظهر فوق اللوقو (اختياري)"
                disabled={busy}
              />
              <button type="button" className={`${styles.btn} ${styles.btnSecondary}`} onClick={() => logoRef.current?.click()} disabled={busy}>
                + إضافة لوقو/صورة
              </button>
              <input
                ref={logoRef}
                type="file"
                accept=".png,.jpg,.jpeg,.webp"
                style={{ display: 'none' }}
                onChange={onPickLogo}
              />
            </div>
          </div>
          <div className={styles.logosGrid}>
            {(logos || []).length === 0 ? (
              <div className={styles.muted}>لا توجد شعارات مضافة بعد.</div>
            ) : (
              (logos || []).map((l) => (
                <div key={l.id} className={styles.logoCard}>
                  {!!l.title && <div className={styles.muted} style={{ marginBottom: 6 }}>{l.title}</div>}
                  <img className={styles.logoImg} src={l.url} alt={l.title || 'logo'} />
                  <div className={styles.logoMeta}>
                    <span>{l.title || 'لوقو'}</span>
                    <button type="button" className={styles.logoDel} onClick={() => deleteLogo(l.id)} disabled={busy}>حذف</button>
                  </div>
                </div>
              ))
            )}
          </div>
          <div className={styles.hint} style={{ marginTop: 8 }}>
            ملاحظة: سيتم عرض هذه الشعارات أعلى ملف HTML عند “تحميل الدعوات (HTML)”.
          </div>
        </div>

        <div className={styles.logosWrap}>
          <div className={styles.row} style={{ marginTop: 0, justifyContent: 'space-between' }}>
            <h4 className={styles.photosTitle}>صور إضافية (تظهر أسفل كل دعوة بحجم صغير)</h4>
            <div className={styles.row} style={{ marginTop: 0 }}>
              <input
                className={`${styles.input} ${styles.smallInput}`}
                value={newPhotoTitle}
                onChange={(e) => setNewPhotoTitle(e.target.value)}
                placeholder="نص يظهر فوق الصورة (اختياري)"
                disabled={busy}
              />
              <button type="button" className={`${styles.btn} ${styles.btnSecondary}`} onClick={() => photoRef.current?.click()} disabled={busy}>
                + إضافة صورة
              </button>
              <input
                ref={photoRef}
                type="file"
                accept=".png,.jpg,.jpeg,.webp"
                style={{ display: 'none' }}
                onChange={onPickPhoto}
              />
            </div>
          </div>
          <div className={styles.logosGrid}>
            {(photos || []).length === 0 ? (
              <div className={styles.muted}>لا توجد صور إضافية بعد.</div>
            ) : (
              (photos || []).map((p) => (
                <div key={p.id} className={styles.logoCard}>
                  {!!p.title && <div className={styles.muted} style={{ marginBottom: 6 }}>{p.title}</div>}
                  <img className={styles.logoImg} src={p.url} alt={p.title || 'photo'} />
                  <div className={styles.logoMeta}>
                    <span>{p.title || 'صورة'}</span>
                    <button type="button" className={styles.logoDel} onClick={() => deletePhoto(p.id)} disabled={busy}>حذف</button>
                  </div>
                </div>
              ))
            )}
          </div>
          <div className={styles.hint} style={{ marginTop: 8 }}>
            هذه الصور ستظهر أسفل كل بطاقة دعوة في ملف HTML.
          </div>
        </div>

        <div className={styles.tableWrap} style={{ marginTop: 14 }}>
          <div ref={rowsTableRef} />
          <div className={styles.dropZone} style={{ marginTop: 0, marginBottom: 12 }}>
            <p className={styles.dropTitle} style={{ marginBottom: 6 }}>تذكير بالإيميل (يُرسل تلقائيًا في الوقت المحدد)</p>
            <div className={styles.row} style={{ marginTop: 0 }}>
              <div>
                <div className={styles.hint} style={{ marginTop: 0 }}>تاريخ الإرسال</div>
                <input
                  className={`${styles.input} ${styles.smallInput}`}
                  type="date"
                  value={remSendDate}
                  onChange={(e) => setRemSendDate(e.target.value)}
                  disabled={busy}
                />
              </div>
              <div>
                <div className={styles.hint} style={{ marginTop: 0 }}>وقت الإرسال</div>
                <input
                  className={`${styles.input} ${styles.smallInput}`}
                  type="time"
                  value={remSendTime}
                  onChange={(e) => setRemSendTime(e.target.value)}
                  disabled={busy}
                />
              </div>
              <div style={{ flex: 1 }}>
                <div className={styles.hint} style={{ marginTop: 0 }}>العنوان (Subject)</div>
                <input
                  className={styles.input}
                  value={remSubject}
                  onChange={(e) => setRemSubject(e.target.value)}
                  placeholder="تذكير بالدعوة"
                  disabled={busy}
                />
              </div>
            </div>
            <div className={styles.row} style={{ marginTop: 10 }}>
              <div style={{ flex: 1 }}>
                <div className={styles.hint} style={{ marginTop: 0 }}>نص التذكير</div>
                <textarea
                  className={styles.input}
                  value={remMessage}
                  onChange={(e) => setRemMessage(e.target.value)}
                  placeholder="اكتب رسالة التذكير هنا…"
                  disabled={busy}
                  rows={3}
                  style={{ resize: 'vertical' }}
                />
              </div>
            </div>
            <div className={styles.row} style={{ marginTop: 10, justifyContent: 'space-between' }}>
              <div className={styles.checkboxes}>
                <label>
                  <input
                    type="checkbox"
                    checked={remEnabledForBatch}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setRemEnabledForBatch(checked);
                      // Do not auto-select; user chooses from the table.
                    }}
                  />{' '}
                  تفعيل التذكير لهذه الدفعة (حدّد من عمود “تذكير” في الجدول)
                </label>
                {remEnabledForBatch && (
                  <>
                    <button type="button" className={`${styles.btn} ${styles.btnSecondary}`} onClick={scrollToInviteSelection} disabled={busy}>
                      اذهب للتحديد
                    </button>
                    <button type="button" className={`${styles.btn} ${styles.btnSecondary}`} onClick={remindSelectAll} disabled={busy}>
                      تحديد الكل
                    </button>
                    <button type="button" className={`${styles.btn} ${styles.btnSecondary}`} onClick={remindClearAll} disabled={busy}>
                      إلغاء تحديد الكل
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

            {Array.isArray(reminders) && reminders.length > 0 && (
              <div style={{ marginTop: 10 }}>
                <div className={styles.hint} style={{ marginTop: 0 }}>التذكيرات</div>
                <div className={styles.logosGrid}>
                  {reminders.map((r) => (
                    <div key={r.id} className={styles.logoCard}>
                      <div className={styles.logoMeta} style={{ alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
                        <span style={{ flex: '1 1 380px', minWidth: 260 }}>
                          <b>{r.subject || 'تذكير'}</b>
                          <div className={styles.muted}>
                            وقت الإرسال: {r.send_at ? String(r.send_at).replace('T', ' ').replace('Z', '') : '—'}
                          </div>
                          <div className={styles.muted}>
                            المستهدف: {r.audience === 'selected' ? 'محدد' : 'الكل (عنده إيميل)'} — عدد: {r.targets_count ?? 0}
                          </div>
                          {r.sent_at && (
                            <div className={styles.muted}>
                              تم الإرسال: {String(r.sent_at).replace('T', ' ').replace('Z', '')} — نجاح: {r.sent_count ?? 0} — فشل: {r.fail_count ?? 0}
                            </div>
                          )}
                        </span>
                        <div style={{ display: 'flex', gap: 8, flex: '0 0 auto', alignSelf: 'flex-start', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                          <button
                            type="button"
                            className={`${styles.btn} ${styles.btnSecondary}`}
                            onClick={() => openReminderTargets(r.id)}
                            disabled={busy}
                          >
                            عرض المستهدفين
                          </button>
                          <button type="button" className={styles.logoDel} onClick={() => deleteReminder(r.id)} disabled={busy || !!r.sent_at}>
                            حذف
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

          {reminderTargetsModalId != null && (
            <div
              role="dialog"
              aria-modal="true"
              onMouseDown={(e) => {
                if (e.target === e.currentTarget) closeReminderTargets();
              }}
              style={{
                position: 'fixed',
                inset: 0,
                background: 'rgba(0,0,0,0.32)',
                backdropFilter: 'blur(6px)',
                WebkitBackdropFilter: 'blur(6px)',
                zIndex: 9999,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 16,
              }}
            >
              <div
                className={styles.dropZone}
                style={{
                  width: 'min(980px, 96vw)',
                  maxHeight: '86vh',
                  overflow: 'auto',
                  margin: 0,
                  background: 'rgba(17, 24, 39, 0.92)',
                  border: '1px solid rgba(255,255,255,0.14)',
                  boxShadow: '0 18px 60px rgba(0,0,0,0.55)',
                }}
              >
                <div className={styles.row} style={{ marginTop: 0, justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontWeight: 800 }}>المستهدفين</div>
                    <div className={styles.muted} style={{ marginTop: 4 }}>
                      تذكير رقم: {reminderTargetsModalId}
                    </div>
                  </div>
                  <button type="button" className={`${styles.btn} ${styles.btnSecondary}`} onClick={closeReminderTargets}>
                    إغلاق
                  </button>
                </div>

                <div className={styles.row} style={{ marginTop: 10, gap: 10, alignItems: 'flex-end' }}>
                  <div style={{ flex: 1 }}>
                    <div className={styles.hint} style={{ marginTop: 0 }}>بحث (اسم / إيميل)</div>
                    <input
                      className={styles.input}
                      value={reminderTargetsSearch}
                      onChange={(e) => setReminderTargetsSearch(e.target.value)}
                      placeholder="اكتب جزء من الاسم أو الإيميل…"
                    />
                  </div>
                </div>

                <div style={{ marginTop: 12 }}>
                  {reminderTargetsLoading.has(Number(reminderTargetsModalId)) ? (
                    <div className={styles.muted}>جاري التحميل…</div>
                  ) : (
                    <div className={styles.tableWrap} style={{ marginTop: 0 }}>
                      <table className={styles.table}>
                        <thead>
                          <tr>
                            <th>الاسم</th>
                            <th>الإيميل</th>
                            <th>الحالة</th>
                            <th>وقت الإرسال</th>
                            <th>سبب الفشل</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(() => {
                            const q = String(reminderTargetsSearch || '').trim().toLowerCase();
                            const rows0 = reminderTargetsById[reminderTargetsModalId] || [];
                            const rows1 = !q
                              ? rows0
                              : rows0.filter((t) => {
                                  const name = String(t?.invitation?.full_name || '').toLowerCase();
                                  const email = String(t?.email || t?.invitation?.email || '').toLowerCase();
                                  return name.includes(q) || email.includes(q);
                                });
                            if (!rows1.length) {
                              return (
                                <tr>
                                  <td colSpan={5} className={styles.muted}>لا يوجد نتائج.</td>
                                </tr>
                              );
                            }
                            return rows1.map((t) => (
                              <tr key={t.id}>
                                <td>{t?.invitation?.full_name || '—'}</td>
                                <td style={{ direction: 'ltr', textAlign: 'left' }}>{t.email || t?.invitation?.email || '—'}</td>
                                <td>
                                  <span
                                    style={{
                                      display: 'inline-block',
                                      padding: '3px 8px',
                                      borderRadius: 999,
                                      fontWeight: 700,
                                      fontSize: 12,
                                      ...statusPillStyle(t.status),
                                    }}
                                  >
                                    {statusLabel(t.status)}
                                  </span>
                                </td>
                                <td>{t.sent_at ? String(t.sent_at).replace('T', ' ').replace('Z', '') : '—'}</td>
                                <td title={t.error || ''} style={{ maxWidth: 320 }}>
                                  {String(t.error || '').trim() ? (
                                    <span className={styles.muted} style={{ display: 'inline-block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 320 }}>
                                      {String(t.error || '').trim()}
                                    </span>
                                  ) : (
                                    '—'
                                  )}
                                </td>
                              </tr>
                            ));
                          })()}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {bulkApplyPrompt && (
            <div
              role="dialog"
              aria-modal="true"
              onMouseDown={(e) => {
                if (e.target === e.currentTarget) setBulkApplyPrompt(null);
              }}
              style={{
                position: 'fixed',
                inset: 0,
                background: 'rgba(0,0,0,0.22)',
                backdropFilter: 'blur(4px)',
                WebkitBackdropFilter: 'blur(4px)',
                zIndex: 10000,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 16,
              }}
            >
              <div
                className={styles.dropZone}
                style={{
                  width: 'min(520px, 94vw)',
                  margin: 0,
                  background: 'rgba(17, 24, 39, 0.94)',
                  border: '1px solid rgba(255,255,255,0.14)',
                  boxShadow: '0 16px 50px rgba(0,0,0,0.55)',
                }}
              >
                <div style={{ fontWeight: 800, marginBottom: 6 }}>تطبيق على الكل؟</div>
                <div className={styles.muted} style={{ marginTop: 0 }}>
                  تم تعبئة <b>{bulkApplyPrompt.label}</b> في أول صف. تبغاه ينطبق على جميع الصفوف؟
                </div>

                <div className={styles.row} style={{ marginTop: 12, justifyContent: 'flex-end', gap: 8 }}>
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnSecondary}`}
                    onClick={() => setBulkApplyPrompt(null)}
                  >
                    لا، يدوي
                  </button>
                  <button
                    type="button"
                    className={styles.btn}
                    onClick={() => {
                      applyToAllRows(bulkApplyPrompt.key, bulkApplyPrompt.value);
                      setBulkApplyPrompt(null);
                    }}
                  >
                    نعم، تطبيق للكل
                  </button>
                </div>
              </div>
            </div>
          )}

          <table className={styles.table}>
            <thead>
              <tr>
                <th>#</th>
                {remEnabledForBatch && <th>تذكير</th>}
                <th>الاسم الكامل *</th>
                <th>رقم الجوال</th>
                <th>الإيميل</th>
                <th>تاريخ الدخول *</th>
                <th>تاريخ بداية المسح *</th>
                <th>وقت بداية المسح *</th>
                <th>وقت الدخول *</th>
                <th>تاريخ انتهاء الباركود *</th>
                <th>وقت انتهاء الباركود *</th>
                <th>عدد المسح</th>
                <th>مفتوح</th>
                <th>حذف</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, idx) => (
                <tr key={idx}>
                  <td>{idx + 1}</td>
                  {remEnabledForBatch && (
                    <td>
                      <input
                        type="checkbox"
                        checked={Boolean(r.remind)}
                        onChange={(e) => setCell(idx, 'remind', e.target.checked)}
                        disabled={busy || !String(r.email || '').trim()}
                        title={String(r.email || '').trim() ? 'إرسال تذكير لهذا الشخص' : 'أضف الإيميل لتفعيل التذكير'}
                        style={{ transform: 'scale(1.15)' }}
                      />
                    </td>
                  )}
                  <td><input className={styles.input} value={r.full_name} onChange={(e) => setCell(idx, 'full_name', e.target.value)} placeholder="مثال: سارة العمري" /></td>
                  <td><input className={`${styles.input} ${styles.smallInput}`} value={r.phone} onChange={(e) => setCell(idx, 'phone', e.target.value)} placeholder="05xxxxxxxx" /></td>
                  <td><input className={styles.input} value={r.email} onChange={(e) => setCell(idx, 'email', e.target.value)} placeholder="name@example.com" /></td>
                  <td>
                    <input
                      className={`${styles.input} ${styles.smallInput}`}
                      type="date"
                      value={r.entry_date}
                      onChange={(e) => {
                        setCell(idx, 'entry_date', e.target.value);
                        offerApplyAll(idx, 'entry_date', e.target.value, 'تاريخ الدخول');
                      }}
                    />
                  </td>
                  <td>
                    <input
                      className={`${styles.input} ${styles.smallInput}`}
                      type="date"
                      value={r.qr_starts_date}
                      onChange={(e) => {
                        setCell(idx, 'qr_starts_date', e.target.value);
                        offerApplyAll(idx, 'qr_starts_date', e.target.value, 'تاريخ بداية المسح');
                      }}
                    />
                  </td>
                  <td>
                    <input
                      className={`${styles.input} ${styles.smallInput}`}
                      type="time"
                      value={r.qr_starts_time}
                      onChange={(e) => {
                        setCell(idx, 'qr_starts_time', e.target.value);
                        offerApplyAll(idx, 'qr_starts_time', e.target.value, 'وقت بداية المسح');
                      }}
                    />
                  </td>
                  <td>
                    <input
                      className={`${styles.input} ${styles.smallInput}`}
                      type="time"
                      value={r.entry_time}
                      onChange={(e) => {
                        setCell(idx, 'entry_time', e.target.value);
                        offerApplyAll(idx, 'entry_time', e.target.value, 'وقت الدخول');
                      }}
                    />
                  </td>
                  <td>
                    <input
                      className={`${styles.input} ${styles.smallInput}`}
                      type="date"
                      value={r.expires_date}
                      onChange={(e) => {
                        setCell(idx, 'expires_date', e.target.value);
                        offerApplyAll(idx, 'expires_date', e.target.value, 'تاريخ انتهاء الباركود');
                      }}
                    />
                  </td>
                  <td>
                    <input
                      className={`${styles.input} ${styles.smallInput}`}
                      type="time"
                      value={r.expires_time}
                      onChange={(e) => {
                        setCell(idx, 'expires_time', e.target.value);
                        offerApplyAll(idx, 'expires_time', e.target.value, 'وقت انتهاء الباركود');
                      }}
                    />
                  </td>
                  <td>
                    <input
                      className={`${styles.input} ${styles.smallInput}`}
                      type="number"
                      min="1"
                      max="10"
                      step="1"
                      dir="ltr"
                      value={Number(r.max_scans || 1)}
                      disabled={Boolean(r.unlimited_scans)}
                      onChange={(e) => setCell(idx, 'max_scans', Number(e.target.value || 1))}
                    />
                  </td>
                  <td>
                    <input
                      type="checkbox"
                      checked={Boolean(r.unlimited_scans)}
                      onChange={(e) => setCell(idx, 'unlimited_scans', e.target.checked)}
                      aria-label="مفتوح (غير محدود)"
                    />
                  </td>
                  <td>
                    <button type="button" className={`${styles.btn} ${styles.btnDanger}`} onClick={() => delRow(idx)} disabled={busy || rows.length <= 1}>حذف</button>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr><td colSpan={10} className={styles.muted}>لا توجد صفوف.</td></tr>
              )}
            </tbody>
          </table>
        </div>

        <div className={styles.footer}>
          <div className={styles.muted}>
            {busy ? 'جاري المعالجة…' : (error ? `خطأ: ${error}` : 'بعد الحفظ سيتم توليد توكن (باركود) لكل شخص.')}
          </div>
          <div className={styles.row} style={{ marginTop: 0 }}>
            <button type="button" className={`${styles.btn} ${styles.btnSecondary}`} onClick={addRow} disabled={busy}>+ إضافة شخص</button>
            <button type="button" className={styles.btn} onClick={submitManual} disabled={busy}>توليد الباركود وإرسال الدعوات</button>
          </div>
        </div>

        {Array.isArray(lastCreated) && lastCreated.length > 0 && (
          <div className={styles.tableWrap} style={{ marginTop: 14 }}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>الاسم</th>
                  <th>الجوال</th>
                  <th>الإيميل</th>
                  <th>عدد المسح</th>
                  <th>التوكن (Barcode)</th>
                </tr>
              </thead>
              <tbody>
                {lastCreated.map((x) => (
                  <tr key={x.id || x.token}>
                    <td>{x.full_name}</td>
                    <td>{x.phone || '—'}</td>
                    <td>{x.email || '—'}</td>
                    <td>{x.unlimited_scans ? 'مفتوح' : (x.max_scans ?? 1)}</td>
                    <td style={{ fontFamily: 'monospace' }}>{x.token}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {Array.isArray(existingInvites) && existingInvites.length > 0 && !remCreateWithInvites && (
          <div className={styles.tableWrap} style={{ marginTop: 14 }}>
            <table className={styles.table}>
              <thead>
                <tr>
                {!remCreateWithInvites && remAudience === 'selected' && <th>تحديد</th>}
                  <th>الاسم</th>
                  <th>الجوال</th>
                  <th>الإيميل</th>
                  <th>عدد المسح</th>
                  <th>المسح الحالي</th>
                  <th>التوكن (Barcode)</th>
                </tr>
              </thead>
              <tbody>
                {existingInvites.map((x) => (
                  <tr
                    key={x.id || x.token}
                    style={!remCreateWithInvites && remAudience === 'selected' && remSelectedIds.has(Number(x.id))
                      ? { outline: '1px solid rgba(37,99,235,.55)', background: 'rgba(37,99,235,.10)' }
                      : undefined}
                  >
                    {!remCreateWithInvites && remAudience === 'selected' && (
                      <td>
                        <input
                          type="checkbox"
                          checked={remSelectedIds.has(Number(x.id))}
                          onChange={() => toggleSelectedInvite(x.id)}
                          disabled={busy || !x.email}
                          title={x.email ? 'إدراج في التذكير' : 'لا يوجد إيميل'}
                          style={{ transform: 'scale(1.25)' }}
                        />
                      </td>
                    )}
                    <td>{x.full_name}</td>
                    <td>{x.phone || '—'}</td>
                    <td>{x.email || '—'}</td>
                    <td>{x.unlimited_scans ? 'مفتوح' : (x.max_scans ?? 1)}</td>
                    <td>{x.scan_count ?? 0}</td>
                    <td style={{ fontFamily: 'monospace' }}>{x.token}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!remCreateWithInvites && remAudience === 'selected' && (
              <div className={styles.hint} style={{ marginTop: 8 }}>
                علّم على الأشخاص هنا. الصف المحدد يتلوّن بالأزرق.
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

