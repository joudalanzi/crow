import React, { useState } from 'react';
import { useScrollReveal } from '../hooks/useScrollReveal';
import styles from './Services.module.css';

const GALLERY_PAGE_SIZE = 4;
const captureImages = [
  '_OAL3720.JPG', '_OAL3721.JPG', '_OAL3722.JPG', '_OAL3723.JPG',
  '_OAL3729.JPG', '_OAL3730.JPG', '_OAL3750.JPG', '_OAL3754.JPG',
  '_OAL3755.JPG', '_OAL3760.JPG', '_OAL3765.JPG', '_OAL3770.JPG',
  '_OAL3775.JPG',
].map((name) => `/capture/${name}`);

const YOUTUBE_LINK = 'https://youtube.com/@crow__em?si=79KhoqDyqenk5xd6';

const servicesList = [
  {
    title: 'الفعاليات الافتراضية',
    desc: 'تنظيم وإدارة الفعاليات الافتراضية والمؤتمرات أونلاين باحترافية.',
    customImage: '/capture/_OAL3729.JPG',
  },
  {
    title: 'التصوير والتوثيق',
    desc: 'تصوير وتوثيق احترافي لجميع فعالياتكم.',
    hasGallery: true,
    customImage: '/capture/_OAL3750.JPG',
  },
  {
    title: 'تنظيم المؤتمرات والمعارض',
    desc: 'تنظيم مؤتمرات ومعارض احترافية من التخطيط حتى التنفيذ والتوثيق، وإدارة الفعاليات المصاحبة بأعلى المعايير.',
    youtube: true,
    customImage: '/capture/_OAL3727.JPG',
  },
];

function Services() {
  const ref = useScrollReveal();
  const [activeGallery, setActiveGallery] = useState(null);
  const [visibleCount, setVisibleCount] = useState(GALLERY_PAGE_SIZE);

  const showMore = () => setVisibleCount((c) => Math.min(c + GALLERY_PAGE_SIZE, captureImages.length));
  const visibleImages = captureImages.slice(0, visibleCount);

  return (
    <section id="services" className={styles.section} ref={ref}>
      <div className={styles.wrapper}>
        <span className={`${styles.tag} reveal`}>خدماتنا</span>
        <h2 className={`${styles.title} reveal`}>ما الذي نقدمه؟</h2>
        <p className={`${styles.subtitle} reveal`}>
          نقدم حزمة متكاملة من الخدمات لتغطية كل احتياجات فعاليتك.
        </p>
        <div className={styles.grid}>
          {servicesList.map((s, i) => (
            <div key={s.title} className={`${styles.card} ${s.customImage ? styles.cardWithImage : ''} reveal`}>
              {s.customImage ? (
                <div className={styles.cardImageWrap}>
                  <img src={s.customImage} alt="" loading="lazy" decoding="async" />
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
              {s.youtube && (
                <a
                  href={YOUTUBE_LINK}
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
              {s.hasGallery && (
                <div className={styles.captureButtonWrap}>
                  <button
                    type="button"
                    className={styles.captureButton}
                    onClick={() => setActiveGallery(activeGallery === i ? null : i)}
                  >
                    عرض الأعمال
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
        {activeGallery !== null && (
          <div className={styles.captureSection}>
            <div className={styles.captureHeader}>
              <h3 className={styles.captureTitle}>أعمال التصوير والتوثيق</h3>
              <p className={styles.captureSubtitle}>معرض من أعمالنا</p>
            </div>
            <div className={styles.captureGrid}>
              {visibleImages.map((src) => (
                <div key={src} className={styles.captureItem}>
                  <div className={styles.captureThumb}>
                    <img src={src} alt="" loading="lazy" decoding="async" />
                  </div>
                  <span className={styles.captureName}>{src.split('/').pop()}</span>
                </div>
              ))}
            </div>
            {visibleCount < captureImages.length && (
              <button type="button" className={styles.captureButton} onClick={showMore} style={{ marginTop: '1rem' }}>
                عرض المزيد
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

export default React.memo(Services);
