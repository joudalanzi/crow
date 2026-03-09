import React, { useState } from 'react';
import { useScrollReveal } from '../hooks/useScrollReveal';
import { useAppData } from '../context/AppDataContext';
import styles from './Services.module.css';

const GALLERY_PAGE_SIZE = 3;
const YOUTUBE_LINK = 'https://youtube.com/@crow__em?si=79KhoqDyqenk5xd6';

function GalleryImage({ src }) {
  const [loaded, setLoaded] = useState(false);
  return (
    <div className={styles.captureItem}>
      <div className={styles.captureThumb}>
        {!loaded && <span className={styles.capturePlaceholder} aria-hidden />}
        <img
          src={src}
          alt=""
          loading="eager"
          decoding="async"
          fetchPriority="low"
          onLoad={() => setLoaded(true)}
          style={{ opacity: loaded ? 1 : 0 }}
          className={styles.captureImg}
        />
      </div>
      <span className={styles.captureName}>{src.split('/').pop()}</span>
    </div>
  );
}

function Services() {
  const ref = useScrollReveal();
  const { services, galleryImages = [], virtualEventsItems = [] } = useAppData();
  const [activeGallery, setActiveGallery] = useState(null);
  const [visibleCount, setVisibleCount] = useState(GALLERY_PAGE_SIZE);

  const galleryList = galleryImages.map((item) => (typeof item === 'string' ? item : item.url));
  const showMore = () => setVisibleCount((c) => Math.min(c + GALLERY_PAGE_SIZE, galleryList.length));
  const visibleImages = galleryList.slice(0, visibleCount);

  return (
    <section id="services" className={styles.section} ref={ref}>
      <div className={styles.wrapper}>
        <span className={`${styles.tag} reveal`}>خدماتنا</span>
        <h2 className={`${styles.title} reveal`}>ما الذي نقدمه؟</h2>
        <p className={`${styles.subtitle} reveal`}>
          نقدم حزمة متكاملة من الخدمات لتغطية كل احتياجات فعاليتك.
        </p>
        <div className={styles.grid}>
          {services.map((s, i) => (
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
              {i === 0 && (
                <div className={styles.captureButtonWrap}>
                  <button
                    type="button"
                    className={styles.captureButton}
                    onClick={() => setActiveGallery(activeGallery === i ? null : i)}
                  >
                    عرض الفعاليات
                  </button>
                </div>
              )}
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
        {activeGallery === 0 && (
          <div className={styles.captureSection}>
            <div className={styles.captureHeader}>
              <h3 className={styles.captureTitle}>عرض الفعاليات</h3>
              <p className={styles.captureSubtitle}>فعاليات افتراضية ومؤتمرات أونلاين</p>
            </div>
            {virtualEventsItems.length > 0 ? (
              <div className={styles.captureGrid}>
                {virtualEventsItems.map((item) => (
                  <div key={item.id} className={styles.captureItem}>
                    <div className={styles.captureThumb}>
                      {item.image && <img src={item.image} alt="" className={styles.captureImg} loading="eager" decoding="async" />}
                    </div>
                    <span className={styles.captureName}>{item.title}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className={styles.emptyGallery}>لا توجد فعاليات لعرضها.</p>
            )}
          </div>
        )}
        {activeGallery === 1 && (
          <div className={styles.captureSection}>
            <div className={styles.captureHeader}>
              <h3 className={styles.captureTitle}>أعمال التصوير والتوثيق</h3>
              <p className={styles.captureSubtitle}>معرض من أعمالنا</p>
            </div>
            <div className={styles.captureGrid}>
              {visibleImages.map((src) => (
                <GalleryImage key={src} src={src} />
              ))}
            </div>
            {visibleCount < galleryList.length && (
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
