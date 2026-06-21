import React, { useMemo, useState } from 'react';
import { useScrollReveal } from '../hooks/useScrollReveal';
import { useAppData } from '../context/AppDataContext';
import { DEFAULT_SERVICES_SECTION } from '../constants/servicesSection';
import styles from './Services.module.css';

function Services() {
  const ref = useScrollReveal();
  const { services, virtualEventsItems = [], servicesSection } = useAppData();
  const section = servicesSection || DEFAULT_SERVICES_SECTION;
  const [activeServiceId, setActiveServiceId] = useState(null);

  const byService = useMemo(() => {
    const map = new Map();
    (virtualEventsItems || []).forEach((x) => {
      const sid = x?.serviceId != null ? String(x.serviceId) : null;
      if (!sid) return;
      if (!map.has(sid)) map.set(sid, []);
      map.get(sid).push(x);
    });
    return map;
  }, [virtualEventsItems]);

  return (
    <section id="services" className={styles.section} ref={ref}>
      <div className={styles.wrapper}>
        <span className={`${styles.tag} reveal`}>{section.tag}</span>
        <h2 className={`${styles.title} reveal`}>{section.title}</h2>
        <p className={`${styles.subtitle} reveal`}>{section.subtitle}</p>
        <div className={styles.grid}>
          {services.map((s) => (
            <div key={s.id} className={`${styles.card} ${s.customImage ? styles.cardWithImage : ''} reveal`}>
              {s.customImage ? (
                <div className={styles.cardImageWrap}>
                  <img src={s.customImage} alt="" loading="eager" decoding="async" />
                </div>
              ) : (
                <div className={styles.iconWrap}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M4 4h16v16H4zM4 4l4 4M4 4l4-4M20 4l-4 4M20 4l-4-4M4 20l4-4M4 20l4 4M20 20l-4-4M20 20l-4 4" />
                  </svg>
                </div>
              )}
              <h3 className={styles.cardTitle}>{s.title}</h3>
              <p className={styles.cardDesc}>{s.desc}</p>

              {(byService.get(String(s.id)) || []).length > 0 && (
                <div className={styles.captureButtonWrap}>
                  <button
                    type="button"
                    className={styles.captureButton}
                    onClick={() => setActiveServiceId(activeServiceId === String(s.id) ? null : String(s.id))}
                  >
                    عرض الفعاليات
                  </button>
                </div>
              )}

              {s.youtube && typeof s.youtube === 'string' && s.youtube.trim() !== '' && (
                <a
                  href={s.youtube.trim()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.youtubeLink}
                  aria-label="شاهد أعمالنا على يوتيوب"
                >
                  <span className={styles.youtubeIcon} aria-hidden>
                    <svg viewBox="0 0 24 24" fill="currentColor">
                      <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/>
                    </svg>
                  </span>
                  <span>شاهد أعمالنا على يوتيوب</span>
                </a>
              )}
            </div>
          ))}
        </div>

        {activeServiceId && (
          <div className={styles.captureSection}>
            <div className={styles.captureHeader}>
              <h3 className={styles.captureTitle}>عرض الفعاليات</h3>
              <p className={styles.captureSubtitle}>
                {(services || []).find((x) => String(x.id) === String(activeServiceId))?.title || ''}
              </p>
            </div>
            {(byService.get(String(activeServiceId)) || []).length > 0 ? (
              <div className={styles.captureGrid}>
                {(byService.get(String(activeServiceId)) || []).map((item) => (
                  <div key={item.id} className={styles.captureItem}>
                    <div className={styles.captureThumb}>
                      {item.image && <img src={item.image} alt="" className={styles.captureImg} loading="eager" decoding="async" />}
                    </div>
                    <span className={styles.captureName}>{item.title}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className={styles.emptyGallery}>لا توجد صور لعرضها.</p>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

export default React.memo(Services);
