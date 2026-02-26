import React, { useState } from 'react';
import { scrollToSection } from '../utils/scrollToSection';
import logo from '../../img1.apng.png';
import styles from './Footer.module.css';

const quickLinks = [
  { id: 'hero', label: 'الرئيسية' },
  { id: 'blog', label: 'المدونة' },
  { id: 'about', label: 'من نحن' },
  { id: 'services', label: 'خدماتنا' },
  { id: 'contact', label: 'تواصل معنا' },
];

const services = [
  'الفعاليات الافتراضية',
  'التصوير والتوثيق',
  'تنظيم المؤتمرات والمعارض',
];

export default function Footer() {
  const [logoError, setLogoError] = useState(false);

  return (
    <footer className={styles.footer}>
      <div className={styles.wrapper}>
        <div className={styles.grid}>
          <div className={styles.col}>
            <h3 className={styles.brand}>
              <img
                src={logo}
                alt=""
                className={styles.brandLogo}
                onError={() => setLogoError(true)}
                style={logoError ? { display: 'none' } : undefined}
              />
              {logoError && <span className={styles.brandIcon} aria-hidden>غ</span>}
              غراب
            </h3>
            <p className={styles.about}>
              شريككم الأمثل في تنظيم الفعاليات والمؤتمرات بأعلى معايير الجودة والاحترافية
            </p>
          </div>
          <div className={styles.col}>
            <h4 className={styles.heading}>روابط سريعة</h4>
            <ul className={styles.links}>
              {quickLinks.map(({ id, label }) => (
                <li key={id}>
                  <button type="button" className={styles.link} onClick={() => scrollToSection(id)}>
                    {label}
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <div className={styles.col}>
            <h4 className={styles.heading}>خدماتنا</h4>
            <ul className={styles.links}>
              {services.map((item) => (
                <li key={item}>
                  <span className={styles.linkStatic}>{item}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className={styles.colContact}>
            <h4 className={styles.heading}>تواصل معنا</h4>
            <ul className={styles.contactList}>
              <li>
                <span className={styles.contactIcon} aria-hidden>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                    <circle cx="12" cy="10" r="3" />
                  </svg>
                </span>
                <span>الرياض، المربع</span>
              </li>
              <li>
                <span className={styles.contactIcon} aria-hidden>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
                  </svg>
                </span>
                <span>920034410</span>
              </li>
              <li>
                <span className={styles.contactIcon} aria-hidden>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
                    <polyline points="22,6 12,13 2,6" />
                  </svg>
                </span>
                <span>grow11gr@gmail.com</span>
              </li>
            </ul>
          </div>
        </div>
        <div className={styles.bottom}>
          <p className={styles.copyright}>
            2024 شركة غراب لتنظيم الفعاليات جميع الحقوق محفوظة
          </p>
        </div>
      </div>
    </footer>
  );
}
