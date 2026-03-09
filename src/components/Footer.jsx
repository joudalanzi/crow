import React, { useState } from 'react';
import { Link } from 'react-router-dom';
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

const socialLinks = [
  { href: 'https://x.com/crow__em?s=21', label: 'X (Twitter)', icon: 'x' },
  { href: 'https://www.instagram.com/crow__em?igsh=MXBkd2h6Zm82cTc2OA%3D%3D&utm_source=qr', label: 'Instagram', icon: 'instagram' },
  { href: 'https://www.tiktok.com/@grow_111?_r=1&_t=ZS-94FlKyaqwld', label: 'TikTok', icon: 'tiktok' },
  { href: 'https://www.linkedin.com/in/%D8%BA%D8%B1%D8%A7%D8%A8-%D9%84%D9%84%D8%AF%D8%B9%D8%A7%D9%8A%D8%A9-%D9%88%D8%A7%D9%84%D8%A5%D8%B9%D9%84%D8%A7%D9%86-66b05a3aa?utm_source=share&utm_campaign=share_via&utm_content=profile&utm_medium=ios_app', label: 'LinkedIn', icon: 'linkedin' },
];

function Footer() {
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
                decoding="async"
                loading="eager"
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
            <div className={styles.socialRow}>
              {socialLinks.map(({ href, label, icon }) => (
                <a
                  key={icon}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.socialLink}
                  aria-label={label}
                >
                  {icon === 'x' && (
                    <svg viewBox="0 0 24 24" fill="currentColor" width="20" height="20" aria-hidden>
                      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                    </svg>
                  )}
                  {icon === 'instagram' && (
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="20" height="20" aria-hidden>
                      <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
                      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                      <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
                    </svg>
                  )}
                  {icon === 'tiktok' && (
                    <svg viewBox="0 0 24 24" fill="currentColor" width="20" height="20" aria-hidden>
                      <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z" />
                    </svg>
                  )}
                  {icon === 'linkedin' && (
                    <svg viewBox="0 0 24 24" fill="currentColor" width="20" height="20" aria-hidden>
                      <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
                    </svg>
                  )}
                </a>
              ))}
            </div>
          </div>
        </div>
        <div className={styles.bottom}>
          <p className={styles.copyright}>
            2024 شركة غراب لتنظيم الفعاليات جميع الحقوق محفوظة
          </p>
          <Link to="/admin" className={styles.adminLink}>الإدارة</Link>
        </div>
      </div>
    </footer>
  );
}

export default React.memo(Footer);
