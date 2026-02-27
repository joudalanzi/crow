import React from 'react';
import { useScrollReveal } from '../hooks/useScrollReveal';
import styles from './WhyUs.module.css';

const items = [
  { title: 'فريق محترف', desc: 'خبراء في تنظيم الفعاليات والمؤتمرات', icon: 'team' },
  { title: 'جودة عالية', desc: 'معايير عالمية في التنفيذ والخدمة', icon: 'quality' },
  { title: 'التزام بالمواعيد', desc: 'نسلم المشاريع في الوقت المتفق عليه', icon: 'time' },
  { title: 'دعم متواصل', desc: 'نرافقك من التخطيط حتى انتهاء الفعالية', icon: 'support' },
];

function WhyUs() {
  const ref = useScrollReveal();

  return (
    <section id="why-us" className={styles.section} ref={ref}>
      <div className={styles.wrapper}>
        <span className={`${styles.tag} reveal`}>لماذا نحن</span>
        <h2 className={`${styles.title} reveal`}>ما الذي يميز غراب؟</h2>
        <div className={`${styles.titleLine} reveal`} />
        <div className={styles.grid}>
          {items.map((item, i) => (
            <div key={item.title} className={`${styles.card} reveal`}>
              <div className={styles.iconWrap}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                  <path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
                </svg>
              </div>
              <h3 className={styles.cardTitle}>{item.title}</h3>
              <p className={styles.cardDesc}>{item.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export default React.memo(WhyUs);
