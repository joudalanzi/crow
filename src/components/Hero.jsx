import React, { useState } from 'react';
import { scrollToSection } from '../utils/scrollToSection';
import logo from '../../img1.apng.png';
import styles from './Hero.module.css';

function Hero() {
  const [logoError, setLogoError] = useState(false);

  return (
    <section id="hero" className={styles.hero}>
      <div className={styles.container}>
        <div className={styles.content}>
          <span className={styles.badge}>شريكك في تنظيم الفعاليات</span>
          <h1 className={styles.title}>نُحقق لك فعاليات ومؤتمرات بمعايير عالمية</h1>
          <p className={styles.description}>
            نقدم خدمات تنظيم المؤتمرات والمعارض وإدارة الفعاليات والتصوير والتوثيق بأعلى معايير الجودة والاحترافية.
          </p>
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
            <img
              src={logo}
              alt="غراب"
              className={styles.logoImg}
              decoding="async"
              onError={() => setLogoError(true)}
              style={logoError ? { display: 'none' } : undefined}
            />
            {logoError && <span className={styles.logoFallback} aria-hidden>غ</span>}
          </div>
        </div>
      </div>
    </section>
  );
}

export default React.memo(Hero);
