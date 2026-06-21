import React from 'react';
import { useScrollReveal } from '../hooks/useScrollReveal';
import { useAppData } from '../context/AppDataContext';
import { DEFAULT_ABOUT } from '../constants/aboutContent';
import styles from './AboutUs.module.css';

function AboutUs() {
  const ref = useScrollReveal();
  const { aboutContent } = useAppData();
  const c = aboutContent || DEFAULT_ABOUT;

  return (
    <section id="about" className={styles.section} ref={ref}>
      <div className={styles.wrapper}>
        <span className={`${styles.tag} reveal`}>{c.tag}</span>
        <h2 className={`${styles.title} reveal`}>
          {c.heading_prefix}{' '}
          <span className={styles.titleHighlight}>{c.heading_highlight}</span>
        </h2>
        <div className={styles.grid}>
          <div className={`${styles.card} reveal`}>
            <div className={styles.iconWrap}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
              </svg>
            </div>
            <h3 className={styles.cardTitle}>{c.phone.title}</h3>
            <p className={styles.cardDetail}>{c.phone.text}</p>
          </div>
          <div className={`${styles.card} reveal`}>
            <div className={styles.iconWrap}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                <circle cx="12" cy="10" r="3" />
              </svg>
            </div>
            <h3 className={styles.cardTitle}>{c.location.title}</h3>
            <p className={styles.cardDetail}>{c.location.text}</p>
          </div>
          <div className={`${styles.card} ${styles.visionCard} reveal`}>
            <div className={styles.iconWrap}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="16" y1="13" x2="8" y2="13" />
                <line x1="16" y1="17" x2="8" y2="17" />
                <polyline points="10 9 9 9 8 9" />
              </svg>
            </div>
            <h3 className={styles.cardTitle}>{c.vision.title}</h3>
            <p className={styles.cardDetail}>{c.vision.text}</p>
          </div>
          <div className={`${styles.card} reveal`}>
            <div className={styles.iconWrap}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10" />
                <line x1="2" y1="12" x2="22" y2="12" />
                <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
              </svg>
            </div>
            <h3 className={styles.cardTitle}>{c.extra.title}</h3>
            <p className={styles.cardDetail}>{c.extra.text}</p>
          </div>
          <div className={`${styles.card} reveal`}>
            <div className={styles.iconWrap}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
                <polyline points="22,6 12,13 2,6" />
              </svg>
            </div>
            <h3 className={styles.cardTitle}>{c.email.title}</h3>
            <p className={styles.cardDetail}>{c.email.text}</p>
          </div>
        </div>
      </div>
    </section>
  );
}

export default React.memo(AboutUs);
