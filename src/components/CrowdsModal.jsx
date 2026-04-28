import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import styles from './CrowdsModal.module.css';
import { adminApi, getToken, API_BASE, normalizeCrowdListResponse } from '../utils/api';

function crowdInviteEmail(inv) {
  if (!inv || typeof inv !== 'object') return '';
  const e = inv.email ?? inv.Email;
  return String(e || '').trim();
}

function crowdInviteHasEmail(inv) {
  return crowdInviteEmail(inv).length > 0;
}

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

function fmtDt(x) {
  if (!x) return '—';
  const d = new Date(x);
  if (Number.isNaN(d.getTime())) return '—';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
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

export default function CrowdsModal({ bookingId, bookingName, onClose, minimalCrowds = false }) {
  const fileRef = useRef(null);
  const logoRef = useRef(null);
  const photoRef = useRef(null);
  const [invitationMessage, setInvitationMessage] = useState('');
  const [invitationMessageSaved, setInvitationMessageSaved] = useState('');
  const [eventDate, setEventDate] = useState(isoDate(Date.now()));
  const [qrStartsTime, setQrStartsTime] = useState('18:00');
  const [pendingExcelFile, setPendingExcelFile] = useState(null);
  const [rows, setRows] = useState(() => [emptyRow(), emptyRow(), emptyRow()]);
  const [sendEmail] = useState(true);
  // Email-only (SMS disabled)
  const [sendSms] = useState(false);
  const [inviteSendDate, setInviteSendDate] = useState(isoDate(Date.now()));
  const [inviteSendTime, setInviteSendTime] = useState(isoTime(Date.now()));
  const [busy, setBusy] = useState(false);
  const [lastCreated, setLastCreated] = useState([]);
  const [existingInvites, setExistingInvites] = useState([]);
  const [existingInvitesPage, setExistingInvitesPage] = useState(1);
  const [existingInvitesMeta, setExistingInvitesMeta] = useState({ lastPage: 1, total: 0, perPage: 200 });
  const [existingInvitesLoading, setExistingInvitesLoading] = useState(false);
  const [error, setError] = useState('');
  const [dateFixMsg, setDateFixMsg] = useState('');
  const dateFixMsgTimerRef = useRef(null);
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
  const [eventUrl, setEventUrl] = useState('');
  const [eventUrlSaved, setEventUrlSaved] = useState('');

  const SOCIAL_PLATFORMS = useMemo(() => ([
    { key: 'instagram', label: 'Instagram', base: 'https://instagram.com/' },
    { key: 'snapchat', label: 'Snapchat', base: 'https://snapchat.com/add/' },
    { key: 'tiktok', label: 'TikTok', base: 'https://www.tiktok.com/@' },
    { key: 'x', label: 'X', base: 'https://x.com/' },
    { key: 'linkedin', label: 'LinkedIn', base: 'https://www.linkedin.com/in/' },
  ]), []);

  const emptySocial = useMemo(
    () => Object.fromEntries(SOCIAL_PLATFORMS.map((p) => [p.key, { username: '', url: '' }])),
    [SOCIAL_PLATFORMS]
  );

  const buildSocialUrl = (platformKey, username) => {
    const u = String(username || '').trim().replace(/^@+/, '');
    if (!u) return '';
    const p = SOCIAL_PLATFORMS.find((x) => x.key === platformKey);
    if (!p) return '';
    return `${p.base}${encodeURIComponent(u)}`;
  };

  const parseContactAccounts = (raw) => {
    const s = String(raw || '').trim();
    if (!s) return emptySocial;
    if (s.startsWith('{')) {
      try {
        const obj = JSON.parse(s);
        if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
          const out = { ...emptySocial };
          for (const p of SOCIAL_PLATFORMS) {
            const v = obj[p.key];
            if (!v || typeof v !== 'object') continue;
            const username = String(v.username || '').trim().replace(/^@+/, '');
            const url = String(v.url || '').trim();
            if (!username && !url) continue;
            out[p.key] = { username, url: url || (username ? buildSocialUrl(p.key, username) : '') };
          }
          return out;
        }
      } catch (_) {}
    }
    // legacy: "Instagram: @name" per line
    const out = { ...emptySocial };
    const lines = s.split(/\r\n|\n|\r/).map((x) => x.trim()).filter(Boolean);
    for (const line of lines) {
      const m = line.match(/^([a-zA-Z ]+)\s*:\s*(.+)$/);
      if (!m) continue;
      const keyRaw = String(m[1] || '').trim().toLowerCase();
      const valRaw = String(m[2] || '').trim();
      const mapKey =
        keyRaw.includes('insta') ? 'instagram' :
        keyRaw.includes('snap') ? 'snapchat' :
        keyRaw.includes('tiktok') ? 'tiktok' :
        (keyRaw === 'x' || keyRaw.includes('twitter')) ? 'x' :
        keyRaw.includes('linked') ? 'linkedin' :
        null;
      if (!mapKey) continue;
      const isUrl = /^https?:\/\//i.test(valRaw);
      const username = isUrl ? '' : valRaw.replace(/^@+/, '');
      out[mapKey] = {
        username,
        url: isUrl ? valRaw : (username ? buildSocialUrl(mapKey, username) : ''),
      };
    }
    return out;
  };

  const serializeContactAccounts = (social) => {
    const obj = {};
    for (const p of SOCIAL_PLATFORMS) {
      const row = social?.[p.key] || {};
      const username = String(row.username || '').trim().replace(/^@+/, '');
      const url = String(row.url || '').trim();
      if (!username && !url) continue;
      obj[p.key] = {
        username,
        url: url || (username ? buildSocialUrl(p.key, username) : ''),
      };
    }
    if (Object.keys(obj).length === 0) return '';
    return JSON.stringify(obj);
  };

  const [companySocial, setCompanySocial] = useState(() => emptySocial);

  const socialIcon = (key) => {
    const common = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', xmlns: 'http://www.w3.org/2000/svg' };
    if (key === 'x') {
      return (
        <svg {...common}>
          <path d="M18.9 3H22l-6.8 7.7L23 21h-6.1l-4.8-6.2L6.7 21H3.5l7.3-8.3L1 3h6.2l4.3 5.7L18.9 3Z" fill="currentColor" />
        </svg>
      );
    }
    if (key === 'instagram') {
      return (
        <svg {...common}>
          <path d="M7.5 2h9A5.5 5.5 0 0 1 22 7.5v9A5.5 5.5 0 0 1 16.5 22h-9A5.5 5.5 0 0 1 2 16.5v-9A5.5 5.5 0 0 1 7.5 2Z" stroke="currentColor" strokeWidth="2" />
          <path d="M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" stroke="currentColor" strokeWidth="2" />
          <path d="M17.8 6.2h.01" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    }
    if (key === 'tiktok') {
      return (
        <svg {...common}>
          <path d="M14 3v10.2a3.8 3.8 0 1 1-3.3-3.77" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <path d="M14 6.2c1.2 1.9 2.9 3 5 3.1" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    }
    if (key === 'linkedin') {
      return (
        <svg {...common}>
          <path d="M4 4h16v16H4V4Z" stroke="currentColor" strokeWidth="2" />
          <path d="M7 10v7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <path d="M7 7.2h.01" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          <path d="M11 17v-4.2c0-2.1 3-2.3 3 0V17" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    }
    // snapchat (simple)
    return (
      <svg {...common}>
        <path d="M12 3c2.2 0 4 1.9 4 4.2 0 1.4-.3 2.2 1.2 3 .7.4 1.6.6 1.6 1.4 0 .9-1.3 1-2 1.2-.6.2-.8.9-.6 1.5.2.6.4 1.2 0 1.6-.5.5-1.5.2-2 .6-.7.5-1.1 1.5-2.2 1.5s-1.5-1-2.2-1.5c-.5-.4-1.5-.1-2-.6-.4-.4-.2-1 0-1.6.2-.6 0-1.3-.6-1.5-.7-.2-2-.3-2-1.2 0-.8.9-1 1.6-1.4C8.3 9.4 8 8.6 8 7.2 8 4.9 9.8 3 12 3Z" stroke="currentColor" strokeWidth="1.8" />
      </svg>
    );
  };

  // ─── RSVP tracking (simple) ───────────────────────────────
  const [rsvpOpen, setRsvpOpen] = useState(false);
  const [rsvpLoading, setRsvpLoading] = useState(false);
  const [rsvpRows, setRsvpRows] = useState([]);
  const [rsvpSettingsOpen, setRsvpSettingsOpen] = useState(false);
  const [rsvpEnabled, setRsvpEnabled] = useState(false);
  const [rsvpOptions, setRsvpOptions] = useState(() => ([
    { key: 'confirmed', label: 'سأحضر' },
    { key: 'declined', label: 'لن أتمكن من الحضور' },
  ]));
  const [rsvpMessage, setRsvpMessage] = useState('مثال: يسعدنا دعوتك، تفضل بتأكيد حضورك عبر الرابط أدناه');
  const [rsvpSaved, setRsvpSaved] = useState({ enabled: false, optionsJson: '', msg: '' });

  const normalizeRsvpOptions = (raw, fallbackYes, fallbackNo) => {
    // Accept JSON string or array; always return [{key,label}]
    const fallback = [
      { key: 'confirmed', label: fallbackYes || 'سأحضر' },
      { key: 'declined', label: fallbackNo || 'لن أتمكن من الحضور' },
    ];
    try {
      const arr = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (!Array.isArray(arr)) return fallback;
      const out = arr
        .map((x) => ({
          key: String(x?.key || '').trim(),
          label: String(x?.label || '').trim(),
        }))
        .filter((x) => x.key && x.label);
      return out.length ? out : fallback;
    } catch {
      return fallback;
    }
  };

  const flashDateFixMsg = (msg) => {
    if (!msg) return;
    setDateFixMsg(msg);
    if (dateFixMsgTimerRef.current) clearTimeout(dateFixMsgTimerRef.current);
    dateFixMsgTimerRef.current = setTimeout(() => setDateFixMsg(''), 2200);
  };

  const rsvpCounts = useMemo(() => {
    const rows0 = rsvpRows || [];
    const opts = Array.isArray(rsvpOptions) ? rsvpOptions : [];
    const norm = (v) => String(v || '').toLowerCase();
    const keySet = new Set(opts.map((o) => norm(o?.key)).filter(Boolean));
    const counts = {};
    for (const o of opts) counts[norm(o?.key)] = 0;
    let noReply = 0;
    for (const x of rows0) {
      const s = norm(x?.rsvp_status);
      if (!s) {
        noReply += 1;
        continue;
      }
      if (keySet.has(s)) counts[s] = (counts[s] || 0) + 1;
      else noReply += 1;
    }
    return { counts, noReply, total: rows0.length };
  }, [rsvpRows, rsvpOptions]);
  const rsvpCountsLabel = useMemo(() => {
    const opts = Array.isArray(rsvpOptions) ? rsvpOptions : [];
    const parts = opts.map((o) => {
      const k = String(o?.key || '').toLowerCase();
      const label = String(o?.label || '').trim() || k;
      const n = rsvpCounts?.counts?.[k] ?? 0;
      return `${label}: ${n}`;
    });
    parts.push(`ما رد: ${rsvpCounts.noReply ?? 0}`);
    return parts.join(' — ');
  }, [rsvpCounts, rsvpOptions]);

  // ─── Reminders ───────────────────────────────────────────
  const [reminders, setReminders] = useState([]);
  const [reminderTargetsById, setReminderTargetsById] = useState(() => ({}));
  const [reminderTargetsLoading, setReminderTargetsLoading] = useState(() => new Set());
  const [reminderTargetsModalId, setReminderTargetsModalId] = useState(null);
  const [reminderTargetsSearch, setReminderTargetsSearch] = useState('');
  const [remSendDate, setRemSendDate] = useState(isoDate(Date.now()));
  const [remSendTime, setRemSendTime] = useState(isoTime(Date.now()));
  const [remSubject, setRemSubject] = useState('تذكير بالدعوة');
  const [remMessage, setRemMessage] = useState('');
  const [remAudience, setRemAudience] = useState('all_with_email'); // all_with_email | selected
  const [remSelectedIds, setRemSelectedIds] = useState(() => new Set());
  const [remCreateWithInvites, setRemCreateWithInvites] = useState(false);
  const [remEnabledForBatch, setRemEnabledForBatch] = useState(false);
  const rowsTableRef = useRef(null);

  // ─── Surveys (استبيانات) ─────────────────────────────────
  const [surveyOpen, setSurveyOpen] = useState(() => Boolean(minimalCrowds));
  const [surveys, setSurveys] = useState([]);
  const [surveyDispatches, setSurveyDispatches] = useState([]);
  const [surveyTitle, setSurveyTitle] = useState('');
  const [surveyIntro, setSurveyIntro] = useState('');
  const [surveyQuestions, setSurveyQuestions] = useState(() => ([
    { type: 'multiple_choice', prompt: 'سؤال 1', required: true, options: [{ label: 'نعم' }, { label: 'لا' }] },
  ]));
  const [surveySendDate, setSurveySendDate] = useState(isoDate(Date.now()));
  const [surveySendTime, setSurveySendTime] = useState('18:00');
  const [surveySubject, setSurveySubject] = useState('استبيان');
  const [surveyMessage, setSurveyMessage] = useState('');
  const [surveyAudience, setSurveyAudience] = useState('all_with_email'); // all_with_email | selected
  const [surveySelectedIds, setSurveySelectedIds] = useState(() => new Set());
  const [surveySelectedSurveyId, setSurveySelectedSurveyId] = useState(null);
  const [surveyTargetsByDispatchId, setSurveyTargetsByDispatchId] = useState(() => ({}));
  const [surveyTargetsModalId, setSurveyTargetsModalId] = useState(null);
  const [surveyTargetsSearch, setSurveyTargetsSearch] = useState('');
  const [surveyTargetsLoading, setSurveyTargetsLoading] = useState(() => new Set());
  const [surveyPreviewId, setSurveyPreviewId] = useState(null);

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
        const evUrl = String(res?.invitation_event_url || '');
        const invMsg = String(res?.invitation_message || '');
        if (!cancelled) {
          setInvitationMessage(invMsg);
          setInvitationMessageSaved(invMsg);
          setCompanyPhone(v);
          setCompanyPhoneSaved(v);
          setCompanyContactLabel(label);
          setCompanyContactLabelSaved(label);
          setCompanyContactEmail(email);
          setCompanyContactEmailSaved(email);
          setCompanyAccounts(accounts);
          setCompanyAccountsSaved(accounts);
          setCompanySocial(parseContactAccounts(accounts));
          setEventUrl(evUrl);
          setEventUrlSaved(evUrl);

          const enabled = Boolean(res?.invitation_rsvp_enabled);
          const msg = String(res?.invitation_rsvp_message || 'مثال: يسعدنا دعوتك، تفضل بتأكيد حضورك عبر الرابط أدناه');
          const yes = String(res?.invitation_rsvp_yes_label || 'سأحضر');
          const no = String(res?.invitation_rsvp_no_label || 'لن أتمكن من الحضور');
          const opts = normalizeRsvpOptions(res?.invitation_rsvp_options, yes, no);
          setRsvpEnabled(enabled);
          setRsvpOptions(opts);
          setRsvpMessage(msg);
          setRsvpSaved({ enabled, optionsJson: JSON.stringify(opts), msg });
        }
      } catch {
        if (!cancelled) {
          setInvitationMessage('');
          setInvitationMessageSaved('');
          setCompanyPhone('');
          setCompanyPhoneSaved('');
          setCompanyContactLabel('للتواصل');
          setCompanyContactLabelSaved('للتواصل');
          setCompanyContactEmail('');
          setCompanyContactEmailSaved('');
          setCompanyAccounts('');
          setCompanyAccountsSaved('');
          setCompanySocial(emptySocial);
          setEventUrl('');
          setEventUrlSaved('');

          setRsvpEnabled(false);
          setRsvpOptions([
            { key: 'confirmed', label: 'سأحضر' },
            { key: 'declined', label: 'لن أتمكن من الحضور' },
          ]);
          setRsvpMessage('مثال: يسعدنا دعوتك، تفضل بتأكيد حضورك عبر الرابط أدناه');
          setRsvpSaved({ enabled: false, optionsJson: JSON.stringify([{ key: 'confirmed', label: 'سأحضر' }, { key: 'declined', label: 'لن أتمكن من الحضور' }]), msg: 'مثال: يسعدنا دعوتك، تفضل بتأكيد حضورك عبر الرابط أدناه' });
        }
      }
    })();
    return () => { cancelled = true; };
  }, [bookingId]);

  const openRsvp = async () => {
    setRsvpOpen(true);
    setRsvpLoading(true);
    setError('');
    try {
      const res = await adminApi.crowdsList(bookingId, 1, 5000);
      setRsvpRows(normalizeCrowdListResponse(res));
    } catch (e) {
      setRsvpRows([]);
      setError(e?.data?.message || 'تعذر تحميل ردود RSVP.');
    } finally {
      setRsvpLoading(false);
    }
  };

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

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [s, d] = await Promise.all([
          adminApi.crowdsSurveys(),
          adminApi.crowdsSurveyDispatches(bookingId),
        ]);
        if (!cancelled) {
          setSurveys(s?.data || []);
          setSurveyDispatches(d?.data || []);
          const first = Array.isArray(s?.data) && s.data.length ? Number(s.data[0].id) : null;
          setSurveySelectedSurveyId((prev) => (prev != null ? prev : first));
        }
      } catch {
        if (!cancelled) {
          setSurveys([]);
          setSurveyDispatches([]);
        }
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
      .filter((x) => x && crowdInviteHasEmail(x))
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
    const row = (reminders || []).find((x) => Number(x?.id) === Number(id));
    const alreadySent = !!row?.sent_at;
    const ok = window.confirm(
      alreadySent
        ? 'هذا التذكير أُرسل بالفعل. الحذف يزيل السجل من القائمة فقط ولا يُلغي الرسائل التي وصلت للبريد. هل تريد المتابعة؟'
        : 'حذف هذا التذكير من الجدولة؟'
    );
    if (!ok) return;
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

  const refreshSurveys = async () => {
    const res = await adminApi.crowdsSurveys();
    const list = res?.data || [];
    setSurveys(list);
    return list;
  };

  const refreshSurveyDispatches = async () => {
    const res = await adminApi.crowdsSurveyDispatches(bookingId);
    const list = res?.data || [];
    setSurveyDispatches(list);
    return list;
  };

  useEffect(() => {
    let cancelled = false;
    if (!surveyOpen) return () => {};
    (async () => {
      try {
        const [s] = await Promise.all([
          refreshSurveys(),
          refreshSurveyDispatches(),
        ]);
        if (cancelled) return;
        const first = Array.isArray(s) && s.length ? Number(s[0].id) : null;
        setSurveySelectedSurveyId((prev) => (prev != null ? prev : first));
      } catch {
        // ignore
      }
    })();
    return () => { cancelled = true; };
  }, [surveyOpen]);

  const toggleSelectedInviteForSurvey = (id) => {
    const n = Number(id);
    if (!Number.isFinite(n)) return;
    setSurveySelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(n)) next.delete(n);
      else next.add(n);
      return next;
    });
  };

  const surveySelectAllInvitesWithEmail = () => {
    const ids = (existingInvites || [])
      .filter((x) => x && crowdInviteHasEmail(x))
      .map((x) => Number(x.id))
      .filter((x) => Number.isFinite(x));
    setSurveySelectedIds(new Set(ids));
  };

  const surveyClearSelectedInvites = () => setSurveySelectedIds(new Set());

  const createSurvey = async () => {
    setBusy(true);
    setError('');
    try {
      const payload = {
        title: String(surveyTitle || '').trim() || 'استبيان',
        intro: String(surveyIntro || '').trim() || null,
        questions: (surveyQuestions || [])
          .map((q) => ({
            type: String(q?.type || 'multiple_choice'),
            prompt: String(q?.prompt || '').trim(),
            required: Boolean(q?.required),
            options: Array.isArray(q?.options)
              ? q.options.map((o) => ({ label: String(o?.label || '').trim() })).filter((o) => o.label)
              : [],
          }))
          .filter((q) => q.prompt),
      };
      if ((payload.questions || []).length < 1) {
        setError('أضف سؤالاً واحداً على الأقل.');
        return;
      }
      const res = await adminApi.createCrowdsSurvey(bookingId, payload);
      const createdId = Number(res?.id || 0) || null;
      const list = await refreshSurveys();
      // select newly created survey if possible, otherwise fall back to first
      const exists = createdId != null && Array.isArray(list) && list.some((x) => Number(x?.id) === createdId);
      const first = Array.isArray(list) && list.length ? Number(list[0].id) : null;
      setSurveySelectedSurveyId(exists ? createdId : first);
      setSurveyTitle('');
      setSurveyIntro('');
      setSurveyQuestions([{ type: 'multiple_choice', prompt: 'سؤال 1', required: true, options: [{ label: 'نعم' }, { label: 'لا' }] }]);
    } catch (e) {
      setError(e?.data?.message || 'فشل إنشاء الاستبيان.');
    } finally {
      setBusy(false);
    }
  };

  const createSurveyDispatch = async () => {
    setBusy(true);
    setError('');
    try {
      const sendAt = asDateTime(surveySendDate, surveySendTime);
      const payload = {
        survey_id: Number(surveySelectedSurveyId),
        send_at: sendAt,
        subject: String(surveySubject || '').trim() || null,
        message: String(surveyMessage || '').trim() || null,
        audience: surveyAudience,
        invitation_ids: surveyAudience === 'selected' ? Array.from(surveySelectedIds) : undefined,
      };
      await adminApi.createCrowdsSurveyDispatch(bookingId, payload);
      await refreshSurveyDispatches();
      if (surveyAudience === 'selected') surveyClearSelectedInvites();
    } catch (e) {
      setError(e?.data?.message || 'فشل جدولة إرسال الاستبيان.');
    } finally {
      setBusy(false);
    }
  };

  const openSurveyTargets = async (dispatchId) => {
    const id = Number(dispatchId);
    if (!Number.isFinite(id)) return;
    setSurveyTargetsModalId(id);
    if (surveyTargetsByDispatchId[id]) return;
    setSurveyTargetsLoading((prev) => new Set(prev).add(id));
    try {
      const res = await adminApi.crowdsSurveyDispatchTargets(bookingId, id);
      setSurveyTargetsByDispatchId((prev) => ({ ...prev, [id]: res?.data || [] }));
    } catch (e) {
      setError(e?.data?.message || 'فشل جلب المستهدفين.');
    } finally {
      setSurveyTargetsLoading((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const closeSurveyTargets = () => {
    setSurveyTargetsModalId(null);
    setSurveyTargetsSearch('');
  };

  const deleteSurveyDispatch = async (id) => {
    if (!id) return;
    setBusy(true);
    setError('');
    try {
      await adminApi.deleteCrowdsSurveyDispatch(bookingId, id);
      await refreshSurveyDispatches();
    } catch (e) {
      setError(e?.data?.message || 'فشل حذف الإرسال.');
    } finally {
      setBusy(false);
    }
  };

  const deleteSurvey = async (id) => {
    if (!id) return;
    setBusy(true);
    setError('');
    try {
      await adminApi.deleteCrowdsSurvey(id);
      const list = await refreshSurveys();
      if (Number(surveySelectedSurveyId) === Number(id)) {
        const first = Array.isArray(list) && list.length ? Number(list[0].id) : null;
        setSurveySelectedSurveyId(first);
      }
    } catch (e) {
      setError(e?.data?.message || 'فشل حذف الاستبيان.');
    } finally {
      setBusy(false);
    }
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
        invitation_event_url: eventUrl.trim() || null,
        invitation_message: invitationMessage.trim() || null,
      });
      const v = String(res?.invitation_contact_value || res?.invitation_company_phone || '');
      const label = String(res?.invitation_contact_label || 'للتواصل');
      const email = String(res?.invitation_contact_email || '');
      const accounts = String(res?.invitation_contact_accounts || '');
      const evUrl = String(res?.invitation_event_url || '');
      const invMsg = String(res?.invitation_message || '');
      setCompanyPhone(v);
      setCompanyPhoneSaved(v);
      setCompanyContactLabel(label);
      setCompanyContactLabelSaved(label);
      setCompanyContactEmail(email);
      setCompanyContactEmailSaved(email);
      setCompanyAccounts(accounts);
      setCompanyAccountsSaved(accounts);
      setCompanySocial(parseContactAccounts(accounts));
      setEventUrl(evUrl);
      setEventUrlSaved(evUrl);
      setInvitationMessage(invMsg);
      setInvitationMessageSaved(invMsg);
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

  const saveRsvpSettings = async () => {
    setBusy(true);
    setError('');
    try {
      const cleaned = (Array.isArray(rsvpOptions) ? rsvpOptions : [])
        .map((x) => ({
          key: String(x?.key || '').trim(),
          label: String(x?.label || '').trim(),
        }))
        .filter((x) => x.key && x.label);
      if (cleaned.length < 2) {
        setError('أضف خيارين على الأقل للرد.');
        return;
      }
      const res = await adminApi.updateCrowdsSettings(bookingId, {
        invitation_rsvp_enabled: Boolean(rsvpEnabled),
        // Backward compatibility: keep yes/no in sync with first 2 options
        invitation_rsvp_yes_label: String(cleaned?.[0]?.label || '').trim() || 'سأحضر',
        invitation_rsvp_no_label: String(cleaned?.[1]?.label || '').trim() || 'لن أتمكن من الحضور',
        invitation_rsvp_message: String(rsvpMessage || '').trim() || null,
        invitation_rsvp_options: JSON.stringify(cleaned),
      });
      const enabled = Boolean(res?.invitation_rsvp_enabled);
      const msg = String(res?.invitation_rsvp_message || '');
      const yes = String(res?.invitation_rsvp_yes_label || 'سأحضر');
      const no = String(res?.invitation_rsvp_no_label || 'لن أتمكن من الحضور');
      const opts = normalizeRsvpOptions(res?.invitation_rsvp_options, yes, no);
      setRsvpEnabled(enabled);
      setRsvpOptions(opts);
      setRsvpMessage(msg || rsvpMessage);
      setRsvpSaved({ enabled, optionsJson: JSON.stringify(opts), msg: msg || '' });
      setRsvpSettingsOpen(false);
    } catch (e) {
      setError(e?.data?.message || 'فشل حفظ إعدادات RSVP.');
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
        setExistingInvitesLoading(true);
        setExistingInvitesPage(1);
        const res = await adminApi.crowdsList(bookingId, 1, 200);
        const list = normalizeCrowdListResponse(res);
        const lastPage = Number(res?.last_page) || Number(res?.meta?.last_page) || 1;
        const total = Number(res?.total) || Number(res?.meta?.total) || list.length;
        const perPage = Number(res?.per_page) || Number(res?.meta?.per_page) || 200;
        if (!cancelled) {
          setExistingInvites(list);
          setExistingInvitesMeta({ lastPage, total, perPage });
        }
      } catch {
        if (!cancelled) {
          setExistingInvites([]);
          setExistingInvitesMeta({ lastPage: 1, total: 0, perPage: 200 });
        }
      } finally {
        if (!cancelled) setExistingInvitesLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [bookingId]);

  const loadMoreExistingInvites = useCallback(async () => {
    if (!bookingId) return;
    if (existingInvitesLoading) return;
    if (existingInvitesPage >= (existingInvitesMeta.lastPage || 1)) return;
    const nextPage = existingInvitesPage + 1;
    setExistingInvitesLoading(true);
    try {
      const res = await adminApi.crowdsList(bookingId, nextPage, existingInvitesMeta.perPage || 200);
      const list = normalizeCrowdListResponse(res);
      const lastPage = Number(res?.last_page) || Number(res?.meta?.last_page) || existingInvitesMeta.lastPage || 1;
      const total = Number(res?.total) || Number(res?.meta?.total) || existingInvitesMeta.total || 0;
      const perPage = Number(res?.per_page) || Number(res?.meta?.per_page) || existingInvitesMeta.perPage || 200;
      setExistingInvites((prev) => [...(prev || []), ...(list || [])]);
      setExistingInvitesPage(nextPage);
      setExistingInvitesMeta({ lastPage, total, perPage });
    } catch {
      // ignore
    } finally {
      setExistingInvitesLoading(false);
    }
  }, [bookingId, existingInvitesLoading, existingInvitesMeta.lastPage, existingInvitesMeta.perPage, existingInvitesMeta.total, existingInvitesPage]);

  useEffect(() => {
    if (!surveyOpen) return;
    let cancelled = false;
    (async () => {
      try {
        setExistingInvitesLoading(true);
        setExistingInvitesPage(1);
        const res = await adminApi.crowdsList(bookingId, 1, 200);
        const list = normalizeCrowdListResponse(res);
        const lastPage = Number(res?.last_page) || Number(res?.meta?.last_page) || 1;
        const total = Number(res?.total) || Number(res?.meta?.total) || list.length;
        const perPage = Number(res?.per_page) || Number(res?.meta?.per_page) || 200;
        if (!cancelled) {
          setExistingInvites(list);
          setExistingInvitesMeta({ lastPage, total, perPage });
        }
      } catch {
        if (!cancelled) {
          setExistingInvites([]);
          setExistingInvitesMeta({ lastPage: 1, total: 0, perPage: 200 });
        }
      } finally {
        if (!cancelled) setExistingInvitesLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [surveyOpen, bookingId]);

  const refreshExistingInvites = useCallback(async () => {
    if (!bookingId) return;
    try {
      setExistingInvitesLoading(true);
      setExistingInvitesPage(1);
      const res = await adminApi.crowdsList(bookingId, 1, 200);
      const list = normalizeCrowdListResponse(res);
      const lastPage = Number(res?.last_page) || Number(res?.meta?.last_page) || 1;
      const total = Number(res?.total) || Number(res?.meta?.total) || list.length;
      const perPage = Number(res?.per_page) || Number(res?.meta?.per_page) || 200;
      setExistingInvites(list);
      setExistingInvitesMeta({ lastPage, total, perPage });
    } catch {
      /* ignore */
    } finally {
      setExistingInvitesLoading(false);
    }
  }, [bookingId]);

  const addRow = () => setRows((prev) => [...prev, emptyRow()]);
  const delRow = (idx) => setRows((prev) => prev.filter((_, i) => i !== idx));
  const deleteRowOrReset = (idx) => {
    if (busy) return;
    setRows((prev) => {
      const list = Array.isArray(prev) ? prev : [];
      if (list.length <= 1) return [emptyRow()];
      return list.filter((_, i) => i !== idx);
    });
  };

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

  const downloadExcelTemplate = async () => {
    try {
      setError('');
      const auth = authHeaders();
      if (!auth) throw new Error('no_auth');
      const res = await fetch(`${API_BASE}/admin/crowds/template`, {
        headers: { Accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', ...auth },
      });
      if (!res.ok) throw new Error('template_failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'crowds_template.xlsx';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch {
      setError('تعذر تنزيل قالب Excel. تأكد أنك مسجّل دخول ثم أعد المحاولة.');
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
        send_sms: false,
        email_send_at: sendEmail ? (asDateTime(inviteSendDate, inviteSendTime) || null) : null,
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
            .filter((x) => x && crowdInviteHasEmail(x))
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
        send_sms: false,
        email_send_at: sendEmail ? (asDateTime(inviteSendDate, inviteSendTime) || null) : null,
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
          .filter((x) => x && crowdInviteHasEmail(x))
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
    // Excel creates temporary lock files like "~$file.xlsx" while the sheet is open.
    // These are NOT valid Excel files and will fail validation/parsing.
    if (typeof file?.name === 'string' && file.name.startsWith('~$')) {
      setError('هذا ملف مؤقت من Excel يبدأ بـ "~$". أغلق ملف الإكسل الأصلي ثم اختر الملف الصحيح (بدون "~$").');
      return;
    }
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
        <div style={minimalCrowds && surveyOpen ? { display: 'none' } : undefined} aria-hidden={minimalCrowds && surveyOpen ? true : undefined}>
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
          <p className={styles.dropTitle} style={{ marginBottom: 6 }}>رسالة الدعوة (تظهر في الإيميل وملف التصدير بدل اسم المشروع، وفي التصدير فوق QR)</p>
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
                companyAccountsSaved !== String(companyAccounts || '') ||
                eventUrlSaved !== String(eventUrl || '') ||
                invitationMessageSaved !== String(invitationMessage || '')
              ) && (
                <div className={styles.hint} style={{ marginTop: 6 }}>
                  يوجد تغييرات غير محفوظة.
                </div>
              )}
            </div>
          </div>
          <div className={styles.row} style={{ marginTop: 10 }}>
            <div style={{ flex: 1 }}>
              <p className={styles.dropTitle} style={{ marginBottom: 6 }}>رابط موقع الفعالية (اختياري) — يظهر فوق الباركود في الإيميل</p>
              <input
                className={styles.input}
                value={eventUrl}
                onChange={(e) => setEventUrl(e.target.value)}
                placeholder="https://example.com"
                disabled={busy}
                dir="ltr"
                style={{ textAlign: 'left' }}
              />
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
              <p className={styles.dropTitle} style={{ marginBottom: 6 }}>حسابات التواصل (اختياري)</p>
              <div className={styles.socialGrid}>
                {SOCIAL_PLATFORMS.map((p) => {
                  const row = companySocial?.[p.key] || { username: '', url: '' };
                  const url = String(row.url || '').trim() || (row.username ? buildSocialUrl(p.key, row.username) : '');
                  const usernameShown = String(row.username || '').trim().replace(/^@+/, '');
                  const linkText = usernameShown ? `@${usernameShown}` : (url ? url : '');
                  return (
                    <div key={p.key} className={styles.socialRow}>
                      <div className={styles.socialHeader}>
                        <div className={styles.socialLabel}>
                          {url ? (
                            <a className={styles.socialIconBtn} href={url} target="_blank" rel="noreferrer" title={`فتح ${p.label}`}>
                              {socialIcon(p.key)}
                            </a>
                          ) : (
                            <span className={styles.socialIconBtnDisabled}>{socialIcon(p.key)}</span>
                          )}
                          <span>{p.label}</span>
                        </div>
                        {url ? (
                          <a className={styles.socialLink} href={url} target="_blank" rel="noreferrer">
                            {linkText || 'فتح'}
                          </a>
                        ) : (
                          <span className={styles.socialLinkMuted}>—</span>
                        )}
                      </div>
                      <div className={styles.socialFields}>
                        <input
                          className={styles.input}
                          value={row.username || ''}
                          onChange={(e) => {
                            const nextUsername = e.target.value;
                            setCompanySocial((prev) => {
                              const next = { ...(prev || emptySocial) };
                              const prevRow = next[p.key] || { username: '', url: '' };
                              const nextRow = { ...prevRow, username: nextUsername };
                              // auto-fill url if empty or if it was auto-generated
                              const autoPrev = prevRow.username ? buildSocialUrl(p.key, prevRow.username) : '';
                              if (!String(prevRow.url || '').trim() || String(prevRow.url || '').trim() === autoPrev) {
                                nextRow.url = nextUsername ? buildSocialUrl(p.key, nextUsername) : '';
                              }
                              next[p.key] = nextRow;
                              const serialized = serializeContactAccounts(next);
                              setCompanyAccounts(serialized);
                              return next;
                            });
                          }}
                          placeholder="يوزر (بدون @) أو اتركه فاضي"
                          disabled={busy}
                          dir="ltr"
                          style={{ textAlign: 'left' }}
                        />
                        <input
                          className={styles.input}
                          value={row.url || ''}
                          onChange={(e) => {
                            const nextUrl = e.target.value;
                            setCompanySocial((prev) => {
                              const next = { ...(prev || emptySocial) };
                              next[p.key] = { ...(next[p.key] || { username: '', url: '' }), url: nextUrl };
                              const serialized = serializeContactAccounts(next);
                              setCompanyAccounts(serialized);
                              return next;
                            });
                          }}
                          placeholder="رابط كامل (اختياري)"
                          disabled={busy}
                          dir="ltr"
                          style={{ textAlign: 'left' }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className={styles.hint} style={{ marginTop: 6 }}>
                اضغط على اسم اليوزر/الرابط لفتح الحساب. سيتم حفظها تلقائياً داخل ملف الدعوات وداخل الإيميل.
              </div>
              <div className={styles.row} style={{ marginTop: 12, justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnSecondary}`}
                  onClick={saveCompanyPhone}
                  disabled={
                    busy || (
                      companyPhoneSaved === String(companyPhone || '') &&
                      companyContactLabelSaved === String(companyContactLabel || '') &&
                      companyContactEmailSaved === String(companyContactEmail || '') &&
                      companyAccountsSaved === String(companyAccounts || '') &&
                      eventUrlSaved === String(eventUrl || '') &&
                      invitationMessageSaved === String(invitationMessage || '')
                    )
                  }
                >
                  حفظ بيانات التواصل
                </button>
              </div>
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
            <button type="button" className={`${styles.btn} ${styles.btnSecondary}`} onClick={downloadExcelTemplate} disabled={busy}>
              تحميل قالب Excel
            </button>
            <button type="button" className={`${styles.btn} ${styles.btnSecondary}`} onClick={exportHtml} disabled={busy}>
              تحميل الدعوات (HTML)
            </button>
            <button type="button" className={`${styles.btn} ${styles.btnSecondary}`} onClick={() => setRsvpSettingsOpen(true)} disabled={busy}>
              تأكيد دعوة
            </button>
            <button type="button" className={`${styles.btn} ${styles.btnSecondary}`} onClick={openRsvp} disabled={busy}>
              متابعة الردود (RSVP)
            </button>
            <button type="button" className={`${styles.btn} ${styles.btnSecondary}`} onClick={() => setSurveyOpen(true)} disabled={busy}>
              استبيان
            </button>
            <div className={styles.checkboxes}>
              <div className={styles.muted} style={{ marginTop: 0 }}>الإرسال يتم عبر الإيميل فقط</div>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls"
              style={{ display: 'none' }}
              onChange={onPickFile}
            />
          </div>
          <div className={styles.row} style={{ marginTop: 10, justifyContent: 'space-between', alignItems: 'flex-end' }}>
            <div className={styles.muted} style={{ marginTop: 0 }}>
              تاريخ/وقت إرسال الدعوة (عند تفعيل الإيميل)
            </div>
            <div className={styles.row} style={{ marginTop: 0 }}>
              <div>
                <div className={styles.hint} style={{ marginTop: 0 }}>تاريخ الإرسال</div>
                <input
                  className={`${styles.input} ${styles.smallInput}`}
                  type="date"
                  value={inviteSendDate}
                  onChange={(e) => setInviteSendDate(e.target.value)}
                  disabled={busy || !sendEmail}
                />
              </div>
              <div>
                <div className={styles.hint} style={{ marginTop: 0 }}>وقت الإرسال</div>
                <input
                  className={`${styles.input} ${styles.smallInput}`}
                  type="time"
                  value={inviteSendTime}
                  onChange={(e) => setInviteSendTime(e.target.value)}
                  disabled={busy || !sendEmail}
                />
              </div>
            </div>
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
                <div style={{ marginTop: 8, display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnSecondary}`}
                    disabled={busy}
                    onClick={() => {
                      const now = Date.now();
                      setRemSendDate(isoDate(now));
                      setRemSendTime(isoTime(now));
                    }}
                    title="تعيين وقت الإرسال للآن"
                  >
                    إرسال الآن
                  </button>
                </div>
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
                <div className={styles.remindersGrid}>
                  {reminders.map((r) => (
                    <div key={r.id} className={styles.reminderCard}>
                      <div className={styles.reminderCardBody}>
                        <div className={styles.reminderCardText}>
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
                        </div>
                        <div className={styles.reminderCardActions}>
                          <button
                            type="button"
                            className={`${styles.btn} ${styles.btnSecondary}`}
                            onClick={() => openReminderTargets(r.id)}
                            disabled={busy}
                          >
                            عرض المستهدفين
                          </button>
                          <button
                            type="button"
                            className={styles.logoDel}
                            onClick={() => deleteReminder(r.id)}
                            disabled={busy}
                            title={r.sent_at ? 'حذف السجل من القائمة (البريد المرسل لا يُلغى)' : 'حذف التذكير'}
                          >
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
                        const v = e.target.value;
                        setCell(idx, 'entry_date', v);
                        // expiry لا يمكن أن يكون قبل entry
                        if (rows?.[idx]?.expires_date && String(rows[idx].expires_date) < v) {
                          setCell(idx, 'expires_date', v);
                          flashDateFixMsg('تنبيه: تاريخ انتهاء الباركود لا يمكن أن يكون قبل تاريخ الدخول. تم ضبطه تلقائياً.');
                        }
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
                      min={r.entry_date || undefined}
                      onChange={(e) => {
                        const v = e.target.value;
                        const minV = rows?.[idx]?.entry_date || '';
                        if (minV && v && v < minV) {
                          flashDateFixMsg('تنبيه: تاريخ انتهاء الباركود لا يمكن أن يكون قبل تاريخ الدخول. تم ضبطه تلقائياً.');
                        }
                        setCell(idx, 'expires_date', minV && v && v < minV ? minV : v);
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
                    <button
                      type="button"
                      className={`${styles.btn} ${styles.btnDanger}`}
                      onClick={() => deleteRowOrReset(idx)}
                      disabled={busy}
                    >
                      حذف
                    </button>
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
            {busy
              ? 'جاري المعالجة…'
              : (error
                ? `خطأ: ${error}`
                : (dateFixMsg
                  ? dateFixMsg
                  : 'بعد الحفظ سيتم توليد توكن (باركود) لكل شخص.'
                )
              )}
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
                  <th>تاريخ إرسال الإيميل</th>
                  <th>تاريخ إرسال SMS</th>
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
                    <td>{fmtDt(x.sent_email_at)}</td>
                    <td>{fmtDt(x.sent_sms_at)}</td>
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
            <div className={styles.row} style={{ justifyContent: 'space-between', margin: '0 0 8px' }}>
              <div className={styles.muted}>
                {`المعروض: ${(existingInvites || []).length} / ${(existingInvitesMeta?.total || existingInvites.length)}`}
              </div>
              {existingInvitesPage < (existingInvitesMeta?.lastPage || 1) && (
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnSecondary}`}
                  onClick={loadMoreExistingInvites}
                  disabled={busy || existingInvitesLoading}
                >
                  {existingInvitesLoading ? 'جاري التحميل…' : 'تحميل المزيد'}
                </button>
              )}
            </div>
            <table className={styles.table}>
              <thead>
                <tr>
                {!remCreateWithInvites && remAudience === 'selected' && <th>تحديد</th>}
                  <th>الاسم</th>
                  <th>الجوال</th>
                  <th>الإيميل</th>
                  <th>تاريخ إرسال الإيميل</th>
                  <th>تاريخ إرسال SMS</th>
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
                          disabled={busy || !crowdInviteHasEmail(x)}
                          title={crowdInviteHasEmail(x) ? 'إدراج في التذكير' : 'لا يوجد إيميل'}
                          style={{ transform: 'scale(1.25)' }}
                        />
                      </td>
                    )}
                    <td>{x.full_name}</td>
                    <td>{x.phone || '—'}</td>
                    <td>{crowdInviteEmail(x) || '—'}</td>
                    <td>{fmtDt(x.sent_email_at)}</td>
                    <td>{fmtDt(x.sent_sms_at)}</td>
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

        {rsvpOpen && (
          <div
            role="dialog"
            aria-modal="true"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setRsvpOpen(false);
            }}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(0,0,0,0.32)',
              backdropFilter: 'blur(6px)',
              WebkitBackdropFilter: 'blur(6px)',
              zIndex: 10001,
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
                  <div style={{ fontWeight: 900 }}>ردود تأكيد الحضور (RSVP)</div>
                  <div className={styles.muted} style={{ marginTop: 4 }}>
                    {rsvpCountsLabel}
                  </div>
                </div>
                <button type="button" className={`${styles.btn} ${styles.btnSecondary}`} onClick={() => setRsvpOpen(false)}>
                  إغلاق
                </button>
              </div>

              {rsvpLoading ? (
                <div className={styles.muted} style={{ marginTop: 12 }}>جاري التحميل…</div>
              ) : (
                <div className={styles.tableWrap} style={{ marginTop: 12 }}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>الاسم</th>
                        <th>الإيميل</th>
                        <th>رقم الجوال</th>
                        <th>حالة RSVP</th>
                        <th>وقت الرد</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rsvpRows.length === 0 ? (
                        <tr><td colSpan={6} className={styles.muted}>لا توجد بيانات.</td></tr>
                      ) : (
                        rsvpRows.map((x, i) => {
                          const s = String(x?.rsvp_status || '').toLowerCase();
                          const opts = Array.isArray(rsvpOptions) ? rsvpOptions : [];
                          const found = opts.find((o) => String(o?.key || '').toLowerCase() === s);
                          const label = found?.label || (s ? s : 'ما رد');
                          return (
                            <tr key={x.id || x.token || i}>
                              <td>{x.id ?? '—'}</td>
                              <td>{x.full_name || '—'}</td>
                              <td>{x.email || '—'}</td>
                              <td>{x.phone || '—'}</td>
                              <td>{label}</td>
                              <td>{x.rsvp_responded_at ? String(x.rsvp_responded_at).replace('T', ' ').replace('Z', '') : '—'}</td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {rsvpSettingsOpen && (
          <div
            role="dialog"
            aria-modal="true"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setRsvpSettingsOpen(false);
            }}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(0,0,0,0.32)',
              backdropFilter: 'blur(6px)',
              WebkitBackdropFilter: 'blur(6px)',
              zIndex: 10002,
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
                  <div style={{ fontWeight: 900 }}>تأكيد الحضور (RSVP)</div>
                  <div className={styles.muted} style={{ marginTop: 4 }}>
                    سيتم وضع رابط RSVP داخل الإيميل عند تفعيل الخيار وحفظه.
                  </div>
                </div>
                <button type="button" className={`${styles.btn} ${styles.btnSecondary}`} onClick={() => setRsvpSettingsOpen(false)} disabled={busy}>
                  إغلاق
                </button>
              </div>

              <div className={styles.row} style={{ marginTop: 12, justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ fontWeight: 800 }}>تفعيل رابط RSVP مع الدعوات</div>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                  <input type="checkbox" checked={Boolean(rsvpEnabled)} onChange={(e) => setRsvpEnabled(e.target.checked)} disabled={busy} />
                </label>
              </div>

              <div className={styles.row} style={{ marginTop: 12 }}>
                <div style={{ flex: 1 }}>
                  <div className={styles.hint} style={{ marginTop: 0 }}>خيارات الرد المتاحة للمدعو</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 8 }}>
                    {(Array.isArray(rsvpOptions) ? rsvpOptions : []).map((opt, idx) => (
                      <div key={opt.key || idx} className={styles.row} style={{ marginTop: 0, alignItems: 'center' }}>
                        <input
                          className={styles.input}
                          value={String(opt?.label || '')}
                          onChange={(e) => {
                            const v = e.target.value;
                            setRsvpOptions((prev) => (prev || []).map((x, i) => (i === idx ? { ...x, label: v } : x)));
                          }}
                          placeholder={idx === 0 ? 'مثال: سأحضر' : 'مثال: لن أتمكن من الحضور'}
                          disabled={busy}
                        />
                        <div className={styles.muted} style={{ minWidth: 120, textAlign: 'left' }}>
                          key: <b>{String(opt?.key || '')}</b>
                        </div>
                        <button
                          type="button"
                          className={`${styles.btn} ${styles.btnSecondary}`}
                          disabled={busy || (Array.isArray(rsvpOptions) ? rsvpOptions.length : 0) <= 2}
                          onClick={() => setRsvpOptions((prev) => (prev || []).filter((_, i) => i !== idx))}
                          title="حذف الخيار"
                        >
                          حذف
                        </button>
                      </div>
                    ))}
                    <div className={styles.row} style={{ marginTop: 0, justifyContent: 'flex-end' }}>
                      <button
                        type="button"
                        className={`${styles.btn} ${styles.btnSecondary}`}
                        disabled={busy}
                        onClick={() => {
                          const key = `opt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
                          setRsvpOptions((prev) => [...(prev || []), { key, label: 'خيار جديد' }]);
                        }}
                      >
                        إضافة خيار
                      </button>
                    </div>
                    <div className={styles.muted} style={{ marginTop: 0 }}>
                      ملاحظة: لا تحذفي كل الخيارات—لازم خيارين على الأقل.
                    </div>
                  </div>
                </div>
              </div>

              <div className={styles.row} style={{ marginTop: 12 }}>
                <div style={{ flex: 1 }}>
                  <div className={styles.hint} style={{ marginTop: 0 }}>نص رسالة RSVP (يظهر في الإيميل)</div>
                  <textarea
                    className={styles.input}
                    value={rsvpMessage}
                    onChange={(e) => setRsvpMessage(e.target.value)}
                    rows={3}
                    style={{ resize: 'vertical' }}
                    disabled={busy}
                  />
                </div>
              </div>

              <div className={styles.row} style={{ marginTop: 12, justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className={`${styles.btn} ${styles.btnSecondary}`} onClick={() => setRsvpSettingsOpen(false)} disabled={busy}>
                  إلغاء
                </button>
                <button
                  type="button"
                  className={styles.btn}
                  onClick={saveRsvpSettings}
                  disabled={busy}
                  title="حفظ إعدادات RSVP"
                >
                  حفظ إعدادات RSVP
                </button>
              </div>
            </div>
          </div>
        )}
        </div>

        {surveyOpen && (
          <div
            role="dialog"
            aria-modal="true"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) {
                setSurveyOpen(false);
                if (minimalCrowds) onClose?.();
              }
            }}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(0,0,0,0.32)',
              backdropFilter: 'blur(6px)',
              WebkitBackdropFilter: 'blur(6px)',
              zIndex: 10003,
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
                  <div style={{ fontWeight: 900 }}>استبيان</div>
                  <div className={styles.muted} style={{ marginTop: 4 }}>
                    أنشئ استبيان ثم جدوله للإرسال على إيميلات الدعوات.
                  </div>
                </div>
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnSecondary}`}
                  onClick={() => {
                    setSurveyOpen(false);
                    if (minimalCrowds) onClose?.();
                  }}
                  disabled={busy}
                >
                  إغلاق
                </button>
              </div>

              <div className={styles.row} style={{ marginTop: 12, gap: 10 }}>
                <div style={{ flex: 1 }}>
                  <div className={styles.hint} style={{ marginTop: 0 }}>عنوان الاستبيان</div>
                  <input className={styles.input} value={surveyTitle} onChange={(e) => setSurveyTitle(e.target.value)} placeholder="مثال: تقييم الفعالية" disabled={busy} />
                </div>
              </div>
              <div className={styles.row} style={{ marginTop: 10, gap: 10 }}>
                <div style={{ flex: 1 }}>
                  <div className={styles.hint} style={{ marginTop: 0 }}>نص (اختياري) يظهر في الإيميل وأعلى الاستبيان</div>
                  <textarea className={styles.input} value={surveyIntro} onChange={(e) => setSurveyIntro(e.target.value)} rows={3} style={{ resize: 'vertical' }} disabled={busy} />
                </div>
              </div>

              <div style={{ marginTop: 10 }}>
                <div className={styles.hint} style={{ marginTop: 0 }}>الأسئلة</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 8 }}>
                  {(surveyQuestions || []).map((q, qIdx) => (
                    <div key={qIdx} className={styles.row} style={{ marginTop: 0, alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
                      <div style={{ flex: 1, minWidth: 260 }}>
                        <input
                          className={styles.input}
                          value={String(q?.prompt || '')}
                          onChange={(e) => setSurveyQuestions((prev) => (prev || []).map((x, i) => (i === qIdx ? { ...x, prompt: e.target.value } : x)))}
                          placeholder={`سؤال ${qIdx + 1}`}
                          disabled={busy}
                        />
                        <div className={styles.row} style={{ marginTop: 8, gap: 10, alignItems: 'center' }}>
                          <select
                            className={`${styles.input} ${styles.smallInput}`}
                            value={String(q?.type || 'multiple_choice')}
                            onChange={(e) => {
                              const v = e.target.value;
                              setSurveyQuestions((prev) => (prev || []).map((x, i) => (i === qIdx ? {
                                ...x,
                                type: v,
                                options: v === 'multiple_choice' ? (Array.isArray(x.options) && x.options.length ? x.options : [{ label: 'نعم' }, { label: 'لا' }]) : [],
                              } : x)));
                            }}
                            disabled={busy}
                          >
                            <option value="multiple_choice">اختيار متعدد</option>
                            <option value="text">إجابة مفتوحة</option>
                          </select>
                          <label className={styles.muted} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                            <input
                              type="checkbox"
                              checked={Boolean(q?.required)}
                              onChange={(e) => setSurveyQuestions((prev) => (prev || []).map((x, i) => (i === qIdx ? { ...x, required: e.target.checked } : x)))}
                              disabled={busy}
                            />
                            مطلوب
                          </label>
                        </div>

                        {String(q?.type || '') === 'multiple_choice' && (
                          <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
                            {(Array.isArray(q?.options) ? q.options : []).map((o, oIdx) => (
                              <div key={oIdx} className={styles.row} style={{ marginTop: 0, gap: 8 }}>
                                <input
                                  className={styles.input}
                                  value={String(o?.label || '')}
                                  onChange={(e) => setSurveyQuestions((prev) => (prev || []).map((x, i) => {
                                    if (i !== qIdx) return x;
                                    const opts = (Array.isArray(x.options) ? x.options : []).map((oo, j) => (j === oIdx ? { ...oo, label: e.target.value } : oo));
                                    return { ...x, options: opts };
                                  }))}
                                  placeholder={`خيار ${oIdx + 1}`}
                                  disabled={busy}
                                />
                                <button
                                  type="button"
                                  className={`${styles.btn} ${styles.btnSecondary}`}
                                  disabled={busy || (Array.isArray(q?.options) ? q.options.length : 0) <= 2}
                                  onClick={() => setSurveyQuestions((prev) => (prev || []).map((x, i) => {
                                    if (i !== qIdx) return x;
                                    const opts = (Array.isArray(x.options) ? x.options : []).filter((_, j) => j !== oIdx);
                                    return { ...x, options: opts };
                                  }))}
                                >
                                  حذف
                                </button>
                              </div>
                            ))}
                            <div className={styles.row} style={{ marginTop: 0, justifyContent: 'flex-end' }}>
                              <button
                                type="button"
                                className={`${styles.btn} ${styles.btnSecondary}`}
                                disabled={busy}
                                onClick={() => setSurveyQuestions((prev) => (prev || []).map((x, i) => {
                                  if (i !== qIdx) return x;
                                  const opts = Array.isArray(x.options) ? x.options : [];
                                  return { ...x, options: [...opts, { label: 'خيار جديد' }] };
                                }))}
                              >
                                إضافة خيار
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button
                          type="button"
                          className={`${styles.btn} ${styles.btnSecondary}`}
                          disabled={busy}
                          onClick={() => setSurveyQuestions((prev) => [...(prev || []), { type: 'multiple_choice', prompt: `سؤال ${((prev || []).length + 1)}`, required: true, options: [{ label: 'نعم' }, { label: 'لا' }] }])}
                        >
                          + سؤال
                        </button>
                        <button
                          type="button"
                          className={styles.logoDel}
                          disabled={busy || (surveyQuestions || []).length <= 1}
                          onClick={() => setSurveyQuestions((prev) => (prev || []).filter((_, i) => i !== qIdx))}
                        >
                          حذف السؤال
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                <div className={styles.row} style={{ marginTop: 12, justifyContent: 'flex-end', gap: 8 }}>
                  <button type="button" className={`${styles.btn} ${styles.btnSecondary}`} onClick={createSurvey} disabled={busy}>
                    حفظ الاستبيان
                  </button>
                </div>
              </div>

              <div style={{ marginTop: 16 }}>
                <div className={styles.hint} style={{ marginTop: 0 }}>جدولة إرسال الاستبيان</div>
                <div className={styles.row} style={{ marginTop: 8, gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                  <div style={{ flex: '1 1 320px', minWidth: 260 }}>
                    <div className={styles.hint} style={{ marginTop: 0 }}>اختر الاستبيان</div>
                    <select
                      className={styles.input}
                      value={surveySelectedSurveyId ?? ''}
                      onChange={(e) => setSurveySelectedSurveyId(e.target.value ? Number(e.target.value) : null)}
                      disabled={busy}
                    >
                      <option value="">— اختر —</option>
                      {(surveys || []).map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.title}{s.booking_name ? ` — ${s.booking_name}` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <div className={styles.hint} style={{ marginTop: 0 }}>تاريخ الإرسال</div>
                    <input className={`${styles.input} ${styles.smallInput}`} type="date" value={surveySendDate} onChange={(e) => setSurveySendDate(e.target.value)} disabled={busy} />
                  </div>
                  <div>
                    <div className={styles.hint} style={{ marginTop: 0 }}>وقت الإرسال</div>
                    <input className={`${styles.input} ${styles.smallInput}`} type="time" value={surveySendTime} onChange={(e) => setSurveySendTime(e.target.value)} disabled={busy} />
                  </div>
                </div>

                <div className={styles.row} style={{ marginTop: 10, gap: 10, flexWrap: 'wrap' }}>
                  <div style={{ flex: 1, minWidth: 260 }}>
                    <div className={styles.hint} style={{ marginTop: 0 }}>العنوان (Subject)</div>
                    <input className={styles.input} value={surveySubject} onChange={(e) => setSurveySubject(e.target.value)} disabled={busy} />
                  </div>
                </div>
                <div className={styles.row} style={{ marginTop: 10, gap: 10, flexWrap: 'wrap' }}>
                  <div style={{ flex: 1, minWidth: 260 }}>
                    <div className={styles.hint} style={{ marginTop: 0 }}>نص الإيميل (اختياري)</div>
                    <textarea className={styles.input} value={surveyMessage} onChange={(e) => setSurveyMessage(e.target.value)} rows={3} style={{ resize: 'vertical' }} disabled={busy} />
                  </div>
                </div>

                <div className={styles.row} style={{ marginTop: 10, justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}>
                  <div className={styles.checkboxes}>
                    <label>
                      <input type="radio" name="survey_aud" checked={surveyAudience === 'all_with_email'} onChange={() => setSurveyAudience('all_with_email')} />
                      كل الإيميلات (المدعوين اللي عندهم إيميل)
                    </label>
                    <label>
                      <input type="radio" name="survey_aud" checked={surveyAudience === 'selected'} onChange={() => setSurveyAudience('selected')} />
                      تحديد أشخاص
                    </label>
                    {surveyAudience === 'selected' && (
                      <>
                        <button type="button" className={`${styles.btn} ${styles.btnSecondary}`} onClick={surveySelectAllInvitesWithEmail} disabled={busy}>
                          تحديد الكل
                        </button>
                        <button type="button" className={`${styles.btn} ${styles.btnSecondary}`} onClick={surveyClearSelectedInvites} disabled={busy}>
                          إلغاء التحديد
                        </button>
                      </>
                    )}
                  </div>
                  <button type="button" className={styles.btn} onClick={createSurveyDispatch} disabled={busy || !surveySelectedSurveyId}>
                    جدولة الإرسال
                  </button>
                </div>

                {surveyAudience === 'selected' && (
                  <div className={styles.tableWrap} style={{ marginTop: 12 }}>
                    {Array.isArray(existingInvites) && existingInvites.filter((x) => x && crowdInviteHasEmail(x)).length > 0 ? (
                      <table className={styles.table}>
                        <thead>
                          <tr>
                            <th>تحديد</th>
                            <th>الاسم</th>
                            <th>الإيميل</th>
                          </tr>
                        </thead>
                        <tbody>
                          {existingInvites
                            .filter((x) => x && crowdInviteHasEmail(x))
                            .map((x) => (
                              <tr key={x.id} style={surveySelectedIds.has(Number(x.id)) ? { outline: '1px solid rgba(37,99,235,.55)', background: 'rgba(37,99,235,.10)' } : undefined}>
                                <td>
                                  <input
                                    type="checkbox"
                                    checked={surveySelectedIds.has(Number(x.id))}
                                    onChange={() => toggleSelectedInviteForSurvey(x.id)}
                                    disabled={busy}
                                    style={{ transform: 'scale(1.2)' }}
                                  />
                                </td>
                                <td>{x.full_name || '—'}</td>
                                <td style={{ direction: 'ltr', textAlign: 'left' }}>{crowdInviteEmail(x)}</td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    ) : (
                      <div className={styles.muted} style={{ padding: 12 }}>
                        {(existingInvites || []).length === 0 ? (
                          <>
                            لم تُحمَّل قائمة المدعوين أو لا يوجد مدعوون لهذا المشروع بعد.
                            <div className={styles.row} style={{ marginTop: 10 }}>
                              <button type="button" className={`${styles.btn} ${styles.btnSecondary}`} onClick={refreshExistingInvites} disabled={busy}>
                                تحديث قائمة المدعوين
                              </button>
                            </div>
                          </>
                        ) : (
                          <>
                            يوجد <strong>{(existingInvites || []).length}</strong> مدعو/ين في المشروع لكن لا يوجد <strong>إيميل</strong> صالح مسجّل لأي منهم (إرسال الاستبيان يعتمد على البريد). راجع الدعوات من قسم إضافة الحشود أو ملف الاستيراد وتأكد من عمود الإيميل.
                            <div className={styles.row} style={{ marginTop: 10 }}>
                              <button type="button" className={`${styles.btn} ${styles.btnSecondary}`} onClick={refreshExistingInvites} disabled={busy}>
                                إعادة تحميل القائمة
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {(Array.isArray(surveys) && surveys.length > 0) && (
                <div style={{ marginTop: 16 }}>
                  <div className={styles.hint} style={{ marginTop: 0 }}>الاستبيانات</div>
                  <div className={styles.logosGrid}>
                    {surveys.map((s) => (
                      <div key={s.id} className={styles.logoCard}>
                        <div className={styles.logoMeta} style={{ alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
                          <span style={{ flex: '1 1 380px', minWidth: 260 }}>
                            <b>{s.title}</b>
                            <div className={styles.muted}>أسئلة: {Array.isArray(s.questions) ? s.questions.length : 0}</div>
                            {surveyPreviewId === Number(s.id) && (
                              <div style={{ marginTop: 8 }}>
                                {(Array.isArray(s.questions) ? s.questions : []).slice(0, 8).map((q, idx) => (
                                  <div key={q.id || idx} className={styles.muted} style={{ marginTop: 4 }}>
                                    {idx + 1}. {q.prompt}
                                    {String(q.type) === 'multiple_choice' && Array.isArray(q.options) && q.options.length > 0 && (
                                      <div className={styles.muted} style={{ marginTop: 2 }}>
                                        الخيارات: {(q.options || []).map((o) => o.label).filter(Boolean).join('، ')}
                                      </div>
                                    )}
                                  </div>
                                ))}
                                {(Array.isArray(s.questions) ? s.questions.length : 0) > 8 && (
                                  <div className={styles.muted} style={{ marginTop: 6 }}>
                                    ... والمزيد
                                  </div>
                                )}
                              </div>
                            )}
                          </span>
                          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                            <button
                              type="button"
                              className={`${styles.btn} ${styles.btnSecondary}`}
                              onClick={() => setSurveyPreviewId((prev) => (Number(prev) === Number(s.id) ? null : Number(s.id)))}
                              disabled={busy}
                            >
                              {surveyPreviewId === Number(s.id) ? 'إخفاء' : 'عرض'}
                            </button>
                            <button type="button" className={styles.logoDel} onClick={() => deleteSurvey(s.id)} disabled={busy}>
                              حذف
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {(Array.isArray(surveyDispatches) && surveyDispatches.length > 0) && (
                <div style={{ marginTop: 16 }}>
                  <div className={styles.hint} style={{ marginTop: 0 }}>إرسالات الاستبيان</div>
                  <div className={styles.logosGrid}>
                    {surveyDispatches.map((d) => (
                      <div key={d.id} className={styles.logoCard}>
                        <div className={styles.logoMeta} style={{ alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
                          <span style={{ flex: '1 1 380px', minWidth: 260 }}>
                            <b>{d.survey_title || 'استبيان'}</b>
                            <div className={styles.muted}>وقت الإرسال: {d.send_at ? String(d.send_at).replace('T', ' ').replace('Z', '') : '—'}</div>
                            <div className={styles.muted}>المستهدف: {d.audience === 'selected' ? 'محدد' : 'الكل (عنده إيميل)'} — عدد: {d.targets_count ?? 0}</div>
                            {d.sent_at && (
                              <div className={styles.muted}>
                                تم الإرسال: {String(d.sent_at).replace('T', ' ').replace('Z', '')} — نجاح: {d.sent_count ?? 0} — فشل: {d.fail_count ?? 0}
                              </div>
                            )}
                          </span>
                          <div style={{ display: 'flex', gap: 8, flex: '0 0 auto', alignSelf: 'flex-start', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                            <button type="button" className={`${styles.btn} ${styles.btnSecondary}`} onClick={() => openSurveyTargets(d.id)} disabled={busy}>
                              عرض المستهدفين
                            </button>
                            <button type="button" className={styles.logoDel} onClick={() => deleteSurveyDispatch(d.id)} disabled={busy || !!d.sent_at}>
                              حذف
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {surveyTargetsModalId != null && (
                <div
                  role="dialog"
                  aria-modal="true"
                  onMouseDown={(e) => {
                    if (e.target === e.currentTarget) closeSurveyTargets();
                  }}
                  style={{
                    position: 'fixed',
                    inset: 0,
                    background: 'rgba(0,0,0,0.32)',
                    backdropFilter: 'blur(6px)',
                    WebkitBackdropFilter: 'blur(6px)',
                    zIndex: 10004,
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
                          إرسال رقم: {surveyTargetsModalId}
                        </div>
                      </div>
                      <button type="button" className={`${styles.btn} ${styles.btnSecondary}`} onClick={closeSurveyTargets}>
                        إغلاق
                      </button>
                    </div>

                    <div className={styles.row} style={{ marginTop: 10, gap: 10, alignItems: 'flex-end' }}>
                      <div style={{ flex: 1 }}>
                        <div className={styles.hint} style={{ marginTop: 0 }}>بحث (اسم / إيميل)</div>
                        <input
                          className={styles.input}
                          value={surveyTargetsSearch}
                          onChange={(e) => setSurveyTargetsSearch(e.target.value)}
                          placeholder="اكتب جزء من الاسم أو الإيميل…"
                        />
                      </div>
                    </div>

                    <div style={{ marginTop: 12 }}>
                      {surveyTargetsLoading.has(Number(surveyTargetsModalId)) ? (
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
                                <th>تمت الإجابة</th>
                                <th>سبب الفشل</th>
                              </tr>
                            </thead>
                            <tbody>
                              {(() => {
                                const q = String(surveyTargetsSearch || '').trim().toLowerCase();
                                const rows0 = surveyTargetsByDispatchId[surveyTargetsModalId] || [];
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
                                      <td colSpan={6} className={styles.muted}>لا يوجد نتائج.</td>
                                    </tr>
                                  );
                                }
                                return rows1.map((t) => (
                                  <tr key={t.id}>
                                    <td>{t?.invitation?.full_name || '—'}</td>
                                    <td style={{ direction: 'ltr', textAlign: 'left' }}>{t.email || t?.invitation?.email || '—'}</td>
                                    <td>{statusLabel(t.status)}</td>
                                    <td>{t.sent_at ? String(t.sent_at).replace('T', ' ').replace('Z', '') : '—'}</td>
                                    <td>{t.submitted_at ? 'نعم' : 'لا'}</td>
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
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

