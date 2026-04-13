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
        entry_at: asDateTime(eventDate, r.entry_time),
        expires_at: asDateTime(r.expires_date, r.expires_time),
        unlimited_scans: Boolean(r.unlimited_scans),
        max_scans: r.unlimited_scans ? null : Number(r.max_scans || 1),
      }))
      .filter((p) => p.full_name || p.phone || p.email);
  }, [rows, eventDate]);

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
        setLastCreated(res?.data || []);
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
      setLastCreated(res?.data || []);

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
      await adminApi.uploadCrowdsLogo(bookingId, file);
      const res = await adminApi.crowdsLogos(bookingId);
      setLogos(res?.data || []);
    } catch (e) {
      setError(e?.data?.message || 'فشل رفع الشعار.');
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
      await adminApi.uploadCrowdsPhoto(bookingId, file);
      const res = await adminApi.crowdsPhotos(bookingId);
      setPhotos(res?.data || []);
    } catch (e) {
      setError(e?.data?.message || 'فشل رفع الصورة.');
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
          <table className={styles.table}>
            <thead>
              <tr>
                <th>#</th>
                <th>الاسم الكامل *</th>
                <th>رقم الجوال</th>
                <th>الإيميل</th>
                <th>تاريخ الدخول *</th>
                <th>بداية المسح (وقت)</th>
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
                  <td><input className={styles.input} value={r.full_name} onChange={(e) => setCell(idx, 'full_name', e.target.value)} placeholder="مثال: سارة العمري" /></td>
                  <td><input className={`${styles.input} ${styles.smallInput}`} value={r.phone} onChange={(e) => setCell(idx, 'phone', e.target.value)} placeholder="05xxxxxxxx" /></td>
                  <td><input className={styles.input} value={r.email} onChange={(e) => setCell(idx, 'email', e.target.value)} placeholder="name@example.com" /></td>
                  {idx === 0 && (
                    <>
                      <td rowSpan={rows.length}>
                        <input
                          className={`${styles.input} ${styles.smallInput}`}
                          type="date"
                          value={eventDate}
                          onChange={(e) => setEventDate(e.target.value)}
                        />
                      </td>
                      <td rowSpan={rows.length}>
                        <input
                          className={`${styles.input} ${styles.smallInput}`}
                          type="time"
                          value={qrStartsTime}
                          onChange={(e) => setQrStartsTime(e.target.value)}
                        />
                      </td>
                    </>
                  )}
                  <td><input className={`${styles.input} ${styles.smallInput}`} type="time" value={r.entry_time} onChange={(e) => setCell(idx, 'entry_time', e.target.value)} /></td>
                  <td><input className={`${styles.input} ${styles.smallInput}`} type="date" value={r.expires_date} onChange={(e) => setCell(idx, 'expires_date', e.target.value)} /></td>
                  <td><input className={`${styles.input} ${styles.smallInput}`} type="time" value={r.expires_time} onChange={(e) => setCell(idx, 'expires_time', e.target.value)} /></td>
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

        {Array.isArray(existingInvites) && existingInvites.length > 0 && (
          <div className={styles.tableWrap} style={{ marginTop: 14 }}>
            <table className={styles.table}>
              <thead>
                <tr>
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
                  <tr key={x.id || x.token}>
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
          </div>
        )}
      </div>
    </div>
  );
}

