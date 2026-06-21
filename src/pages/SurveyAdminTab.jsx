import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useAdminProjectsList, getProjectDisplayLabel } from '../hooks/useAdminProjectsList';
import CrowdsModal from '../components/CrowdsModal';
import styles from './AdminDashboard.module.css';

export default function SurveyAdminTab({ bookingId = '', onSelectBooking }) {
  const { hasPermission } = useAuth();
  const canManageCrowds = hasPermission('crowds.manage');
  const { projects, projectsLoading, projectsError, bookingLabel, canSeeAllProjects } =
    useAdminProjectsList(bookingId);
  const [crowdSurveyOpen, setCrowdSurveyOpen] = useState(false);

  useEffect(() => {
    if (bookingId && canManageCrowds) setCrowdSurveyOpen(true);
    else setCrowdSurveyOpen(false);
  }, [bookingId, canManageCrowds]);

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
      onSelectBooking?.('');
      return;
    }
    onSelectBooking?.(String(next));
  };

  const openSurveyForProject = (id) => {
    onSelectBooking?.(String(id ?? ''));
  };

  if (!canManageCrowds) {
    return (
      <section className={styles.section}>
        <h3 className={styles.sectionTitle}>استبيان المشاريع</h3>
        <p className={styles.empty} role="alert">
          غير مصرح — تحتاج صلاحية إدارة الحشود (crowds.manage) لفتح الاستبيان.
        </p>
      </section>
    );
  }

  return (
    <section className={styles.section}>
      <h3 className={styles.sectionTitle}>{title}</h3>
      <p className={styles.sectionHint}>
        هذه الصفحة للاستبيان فقط. الماسح يفتح من{' '}
        <Link to="/admin?tab=attendance" className={styles.inlineLink}>
          لوحة الحضور
        </Link>{' '}
        وليس من هنا.
      </p>

      {canSeeAllProjects && (
        <div className={styles.surveyPickerRow}>
          <label className={styles.field}>
            <span>المشروع</span>
            <select
              className={styles.select}
              value={bookingId ? String(bookingId) : 'all'}
              onChange={handleProjectChange}
              disabled={projectsLoading && projects.length === 0}
              aria-label="اختيار مشروع للاستبيان"
            >
              <option value="all">— اختر مشروعاً —</option>
              {projects.map((b) => {
                const label = getProjectDisplayLabel(b);
                return (
                  <option key={b.id ?? label} value={String(b.id ?? '')}>
                    {label}
                  </option>
                );
              })}
            </select>
          </label>
          {projectsLoading && projects.length === 0 ? (
            <p className={styles.meta}>جاري تحميل المشاريع…</p>
          ) : projectsError ? (
            <p className={styles.empty} role="alert">
              {projectsError}
            </p>
          ) : null}
        </div>
      )}

      {!bookingId && canSeeAllProjects && (
        <>
          <p className={styles.sectionHint}>اختر مشروعاً لفتح الاستبيان الخاص به.</p>
          {projectsError && !projectsLoading ? (
            <p className={styles.empty} role="alert">
              {projectsError}
            </p>
          ) : projectsLoading && projects.length === 0 ? (
            <p className={styles.empty}>جاري تحميل المشاريع…</p>
          ) : (
            <div className={styles.interfacePickerGrid}>
              {projects.length === 0 ? (
                <p className={styles.empty}>لا توجد مشاريع.</p>
              ) : (
                projects.map((b) => {
                  const label = getProjectDisplayLabel(b);
                  const sub =
                    b?.date || b?.event_date || b?.start_date || b?.created_at || '';
                  return (
                    <button
                      key={b.id ?? label}
                      type="button"
                      className={styles.interfaceCard}
                      onClick={() => openSurveyForProject(b.id)}
                    >
                      <span className={styles.interfaceCardTitle}>{label}</span>
                      <span className={styles.interfaceCardPath}>
                        #{b.id ?? '—'}
                        {sub ? ` · ${String(sub)}` : ''}
                      </span>
                      <span className={styles.interfaceCardAction}>فتح الاستبيان ←</span>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </>
      )}

      {!canSeeAllProjects && !bookingId && (
        <p className={styles.empty} role="alert">
          لا تملك صلاحية عرض قائمة المشاريع. افتح الرابط مع معرّف المشروع، مثال:{' '}
          <span dir="ltr">/admin?tab=survey&amp;booking_id=5</span>
        </p>
      )}

      {bookingId && (
        <div className={styles.formActions} style={{ marginTop: '0.5rem' }}>
          <button type="button" className={styles.submitBtn} onClick={() => setCrowdSurveyOpen(true)}>
            فتح الاستبيان
          </button>
          {canSeeAllProjects && (
            <button type="button" className={styles.secondaryBtn} onClick={() => onSelectBooking?.('')}>
              عرض كل المشاريع
            </button>
          )}
        </div>
      )}

      {crowdSurveyOpen && bookingId && (
        <CrowdsModal
          bookingId={crowdsModalBookingId}
          bookingName={bookingLabel || `مشروع #${bookingId}`}
          onClose={() => setCrowdSurveyOpen(false)}
          minimalCrowds
          adminTheme
        />
      )}
    </section>
  );
}
