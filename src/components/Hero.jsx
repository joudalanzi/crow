import React, { useEffect, useState } from 'react';
import { scrollToSection } from '../utils/scrollToSection';
import { useAppData } from '../context/AppDataContext';
import { resolveBrandLogoSrc } from '../utils/brandLogo';
import styles from './Hero.module.css';

function Hero() {
  const { homeHero, homeReady } = useAppData();
  const [logoError, setLogoError] = useState(false);
  const logoSrc = resolveBrandLogoSrc(homeHero, { ready: homeReady });

  useEffect(() => {
    setLogoError(false);
  }, [logoSrc]);

  return (
    <section id="hero" className={styles.hero}>
      <div className={styles.container}>
        <div className={styles.content}>
          <span className={styles.badge}>{homeHero?.badge}</span>
          <h1 className={styles.title}>{homeHero?.title}</h1>
          <p className={styles.description}>{homeHero?.description}</p>
          <div className={styles.actions}>
            <button type="button" className={styles.primaryBtn} onClick={() => scrollToSection('contact')}>
              احجز الآن
            </button>
            <button type="button" className={styles.secondaryBtn} onClick={() => scrollToSection('services')}>
              خدماتنا
            </button>
          </div>
        </div>
        <div className={styles.visual}>
          <div className={styles.logoWrap}>
            {logoSrc && !logoError ? (
              <img
                src={logoSrc}
                alt={homeHero?.brand || 'غراب'}
                className={styles.logoImg}
                decoding="async"
                onError={() => setLogoError(true)}
              />
            ) : logoError ? (
              <span className={styles.logoFallback} aria-hidden>غ</span>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}

export default React.memo(Hero);
