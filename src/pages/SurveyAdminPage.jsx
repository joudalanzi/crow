import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { adminApi } from '../utils/api';
import { useAuth } from '../context/AuthContext';
import CrowdsModal from '../components/CrowdsModal';
import styles from './AttendanceDashboardPage.module.css';

export default function SurveyAdminPage() {
  const { hasPermission } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const bookingId = params.get('booking_id') || '';

  const [projects, setProjects] = useState([]);
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [projectsError, setProjectsError] = useState('');
  const [bookingLabel, setBookingLabel] = useState('');
  const [crowdSurveyOpen, setCrowdSurveyOpen] = useState(false);

  const canManageCrowds = hasPermission('crowds.manage');
  const canSeeAllProjects = hasPermission('bookings.view');

  useEffect(() => {
    if (bookingId && canManageCrowds) setCrowdSurveyOpen(true);
    else setCrowdSurveyOpen(false);
  }, [bookingId, canManageCrowds]);

  useEffect(() => {
    let cancelled = false;
    if (!canSeeAllProjects) {
      setProjects([]);
      setProjectsError(bookingId ? '' : 'لا تملك صلاحية عرض قائمة المشاريع.');
      if (bookingId) {
        setBookingLabel(`مشروع #${bookingId}`);
      } else {
        setBookingLabel('');
      }
      return;
    }
    setProjectsLoading(true);
    setProjectsError('');
    adminApi
      .bookings({ page: 1, perPage: 200 })
      .then((res) => {
        if (cancelled) return;
        const list = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
        setProjects(list);
        if (bookingId) {
          const found = list.find((b) => String(b?.id) === String(bookingId));
          const label =
            found?.name ||
            found?.title ||
            found?.customer_name ||
            found?.customerName ||
            (found?.id != null ? `مشروع #${found.id}` : '');
          setBookingLabel(label || `مشروع #${bookingId}`);
        } else {
          setBookingLabel('');
        }
      })
      .catch((e) => {
        if (cancelled) return;
        setProjects([]);
        setProjectsError(e?.data?.message || 'تعذر تحميل قائمة المشاريع.');
        setBookingLabel(bookingId ? `مشروع #${bookingId}` : '');
      })
      .finally(() => {
        if (!cancelled) setProjectsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [bookingId, canSeeAllProjects]);

  const title = useMemo(() => {
    if (!bookingId) return 'استبيان المشاريع';
    if (bookingLabel) return `استبيان — ${bookingLabel}`;
    return `استبيان — مشروع #${bookingId}`;
  }, [bookingId, bookingLabel]);

  const crowdsModalBookingId = useMemo(() => {
    const n = Number(bookingId);
    return Number.isFinite(n) ? n : bookingId;
  }, [bookingId]);

  const handleProjectChange = (ev) => {
    const next = ev.target.value;
    if (!next || next === 'all') {
      navigate('/admin/survey');
      return;
    }
    navigate(`/admin/survey?booking_id=${encodeURIComponent(String(next))}`);
  };

  if (!canManageCrowds) {
    return (
      <div className={styles.wrap} dir="rtl">
        <header className={styles.header}>
          <h1 className={styles.title}>استبيان المشاريع</h1>
          <Link className={styles.back} to="/admin">
            ← العودة للوحة الإدارة
          </Link>
        </header>
        <p className={styles.err} role="alert">
          غير مصرح — تحتاج صلاحية إدارة الحشود (crowds.manage) لفتح الاستبيان.
        </p>
      </div>
    );
  }

  return (
    <div className={styles.wrap} dir="rtl">
      <header className={styles.header}>
        <h1 className={styles.title}>{title}</h1>
        <div className={styles.actions}>
          {bookingId ? (
            <Link className={styles.linkBtn} to={`/admin/attendance?booking_id=${encodeURIComponent(String(bookingId))}`}>
              لوحة الحضور (نفس المشروع)
            </Link>
          ) : null}
          <Link className={styles.linkBtn} to="/admin?tab=projects">
            المشاريع
          </Link>
          <Link className={styles.back} to="/admin">
            ← العودة للوحة الإدارة
          </Link>
        </div>
      </header>

      <p className={styles.projectsHint} style={{ margin: '0 0 14px' }}>
        هذه الصفحة للاستبيان فقط. الماسح يفتح من لوحة الحضور وليس من هنا.
      </p>

      {canSeeAllProjects && (
        <section className={styles.projectPickerSection} aria-label="اختيار مشروع">
          <div className={styles.projectPickerRow}>
            <div className={styles.projectPickerLabel}>المشروع</div>
            <div className={styles.projectPickerField}>
              <select
                className={styles.projectPickerSelect}
                value={bookingId ? String(bookingId) : 'all'}
                onChange={handleProjectChange}
                disabled={projectsLoading}
                aria-label="اختيار مشروع للاستبيان"
              >
                <option value="all">— اختر مشروعاً —</option>
                {projects.map((b) => {
                  const label =
                    b?.name ||
                    b?.title ||
                    b?.customer_name ||
                    b?.customerName ||
                    (b?.id != null ? `مشروع #${b.id}` : 'مشروع');
                  return (
                    <option key={b.id ?? label} value={String(b.id ?? '')}>
                      {label}
                    </option>
                  );
                })}
              </select>
              {projectsLoading ? (
                <span className={styles.projectPickerHint}>جاري تحميل المشاريع…</span>
              ) : projectsError ? (
                <span className={styles.projectPickerErr}>{projectsError}</span>
              ) : null}
            </div>
          </div>
        </section>
      )}

      {!bookingId && canSeeAllProjects && (
        <section className={styles.projectsSection} aria-label="قائمة المشاريع">
          <div className={styles.projectsHeaderRow}>
            <h2 className={styles.projectsTitle}>المشاريع</h2>
            <p className={styles.projectsHint}>اختر مشروعاً لفتح الاستبيان الخاص به.</p>
          </div>
          {projectsLoading && <p className={styles.muted}>جاري تحميل المشاريع…</p>}
          {projectsError && !projectsLoading && (
            <p className={styles.err} role="alert">
              {projectsError}
            </p>
          )}
          {!projectsLoading && !projectsError && (
            <div className={styles.projectsGrid}>
              {projects.length === 0 ? (
                <div className={styles.projectEmpty}>لا توجد مشاريع.</div>
              ) : (
                projects.map((b) => {
                  const label =
                    b?.name ||
                    b?.title ||
                    b?.customer_name ||
                    b?.customerName ||
                    (b?.id != null ? `مشروع #${b.id}` : 'مشروع');
                  const sub =
                    b?.date ||
                    b?.event_date ||
                    b?.start_date ||
                    b?.created_at ||
                    '';
                  return (
                    <div key={b.id ?? label} className={styles.projectCard}>
                      <Link
                        className={styles.projectMainLink}
                        to={`/admin/survey?booking_id=${encodeURIComponent(String(b.id ?? ''))}`}
                        title="فتح الاستبيان لهذا المشروع"
                      >
                        <div className={styles.projectName}>{label}</div>
                        <div className={styles.projectMeta}>
                          <span>#{b.id ?? '—'}</span>
                          {sub ? <span className={styles.projectDot}>•</span> : null}
                          {sub ? <span className={styles.projectSub}>{String(sub)}</span> : null}
                        </div>
                      </Link>
                      <div className={styles.projectActionsRow}>
                        <Link
                          className={styles.linkBtn}
                          to={`/admin/survey?booking_id=${encodeURIComponent(String(b.id ?? ''))}`}
                          title="فتح الاستبيان"
                        >
                          فتح الاستبيان
                        </Link>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </section>
      )}

      {!canSeeAllProjects && !bookingId && (
        <p className={styles.err} role="alert">
          لا تملك صلاحية عرض قائمة المشاريع. افتح الرابط مع معرّف المشروع، مثال:{' '}
          <span dir="ltr">/admin/survey?booking_id=5</span>
        </p>
      )}

      {bookingId && (
        <div className={styles.actions} style={{ marginTop: 12 }}>
          <button
            type="button"
            className={styles.projectScanBtn}
            style={{ cursor: 'pointer', fontFamily: 'inherit' }}
            onClick={() => setCrowdSurveyOpen(true)}
          >
            فتح الاستبيان
          </button>
        </div>
      )}

      {crowdSurveyOpen && bookingId && (
        <CrowdsModal
          bookingId={crowdsModalBookingId}
          bookingName={bookingLabel || `مشروع #${bookingId}`}
          onClose={() => setCrowdSurveyOpen(false)}
          minimalCrowds
        />
      )}
    </div>
  );
}
