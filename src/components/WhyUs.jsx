import React, { useState } from 'react';
import { useScrollReveal } from '../hooks/useScrollReveal';
import { useAppData } from '../context/AppDataContext';
import { storagePublicUrl } from '../utils/api';
import { DEFAULT_WHY_US } from '../constants/whyUsContent';
import styles from './WhyUs.module.css';

const ACCENT_CLASS = ['accentGreen', 'accentBlue', 'accentOrange', 'accentPurple'];

function DefaultIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

function WhyUsCard({ item, index }) {
  const accent = ACCENT_CLASS[index] || ACCENT_CLASS[0];
  const src = item.image_url || (item.image ? storagePublicUrl(item.image) : '');
  const [flipped, setFlipped] = useState(false);

  const toggle = () => setFlipped((f) => !f);

  return (
    <div className={`${styles.cardScene} ${flipped ? styles.cardSceneActive : ''}`}>
      <button
        type="button"
        className={`${styles.cardFlip} ${flipped ? styles.flipped : ''}`}
        onClick={toggle}
        aria-pressed={flipped}
        aria-label={flipped ? `إغلاق: ${item.title}` : `عرض تفاصيل: ${item.title}`}
      >
        <div className={styles.cardInner}>
          <div className={styles.cardFaceFront}>
            <div
              className={`${styles.cardMedia} ${src ? styles.cardMediaHasImage : styles[accent]}`}
            >
              {src ? (
                <img
                  src={src}
                  alt=""
                  className={styles.cardImage}
                  loading="lazy"
                  decoding="async"
                />
              ) : (
                <span className={styles.mediaIcon} aria-hidden>
                  <DefaultIcon />
                </span>
              )}
            </div>
            <div className={styles.cardBody}>
              <h3 className={styles.cardTitle}>{item.title}</h3>
              <span className={styles.cardHint}>{flipped ? 'اضغط للرجوع' : 'اضغط للتفاصيل'}</span>
            </div>
          </div>

          <div className={styles.cardFaceBack}>
            <h3 className={styles.backTitle}>{item.title}</h3>
            <p className={styles.backDesc}>{item.desc}</p>
            <span className={styles.backHint}>اضغط للرجوع</span>
          </div>
        </div>
      </button>
    </div>
  );
}

function WhyUs() {
  const ref = useScrollReveal();
  const { whyUsContent } = useAppData();
  const c = whyUsContent || DEFAULT_WHY_US;

  return (
    <section id="why-us" className={styles.section} ref={ref}>
      <div className={styles.wrapper}>
        <span className={`${styles.tag} reveal`}>{c.tag}</span>
        <h2 className={`${styles.title} reveal`}>{c.title}</h2>
        <div className={`${styles.titleLine} reveal`} />
        <div className={styles.grid}>
          {c.cards.map((item, i) => (
            <div key={`${item.title}-${i}`} className="reveal">
              <WhyUsCard item={item} index={i} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export default React.memo(WhyUs);
