import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAppData } from '../context/AppDataContext';
import { resolveBrandLogoSrc } from '../utils/brandLogo';
import { DEFAULT_SOCIAL_MEDIA } from '../constants/socialMediaContent';
import { SEO_PATH_BY_PAGE_KEY } from '../constants/seoPages';
import styles from './Footer.module.css';

const quickLinks = [
  { label: 'الرئيسية', to: SEO_PATH_BY_PAGE_KEY.home },
  { label: 'المدونة', to: SEO_PATH_BY_PAGE_KEY.blog },
  { label: 'من نحن', to: SEO_PATH_BY_PAGE_KEY.about },
  { label: 'خدماتنا', to: SEO_PATH_BY_PAGE_KEY.services },
  { label: 'تواصل معنا', to: SEO_PATH_BY_PAGE_KEY.contact },
];

const services = [
  'الفعاليات الافتراضية',
  'التصوير والتوثيق',
  'تنظيم المؤتمرات والمعارض',
];

function SocialIcon({ icon }) {
  if (icon === 'x') {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" width="20" height="20" aria-hidden>
        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
      </svg>
    );
  }
  if (icon === 'instagram') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="20" height="20" aria-hidden>
        <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
        <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
        <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
      </svg>
    );
  }
  if (icon === 'tiktok') {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" width="20" height="20" aria-hidden>
        <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z" />
      </svg>
    );
  }
  if (icon === 'linkedin') {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" width="20" height="20" aria-hidden>
        <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
      </svg>
    );
  }
  return null;
}

function Footer() {
  const { socialMediaContent, socialMediaReady } = useAppData();
  const c = socialMediaContent || DEFAULT_SOCIAL_MEDIA;
  const [logoError, setLogoError] = useState(false);
  const logoSrc = resolveBrandLogoSrc(c, { ready: socialMediaReady });
  const socialLinks = (c.social || []).filter((item) => item.url);

  useEffect(() => {
    setLogoError(false);
  }, [logoSrc]);

  return (
    <footer className={styles.footer}>
      <div className={styles.wrapper}>
        <div className={styles.grid}>
          <div className={styles.col}>
            <h3 className={styles.brand}>
              {logoSrc && !logoError ? (
                <img
                  src={logoSrc}
                  alt=""
                  className={styles.brandLogo}
                  decoding="async"
                  loading="eager"
                  onError={() => setLogoError(true)}
                />
              ) : logoError ? (
                <span className={styles.brandIcon} aria-hidden>غ</span>
              ) : null}
              {c.brand_name}
            </h3>
            <p className={styles.about}>{c.about_text}</p>
          </div>
          <div className={styles.col}>
            <h4 className={styles.heading}>روابط سريعة</h4>
            <ul className={styles.links}>
              {quickLinks.map(({ label, to }) => (
                <li key={to}>
                  <Link to={to} className={styles.link}>{label}</Link>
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
            <h4 className={styles.heading}>{c.social_heading}</h4>
            <div className={styles.socialRow}>
              {socialLinks.map(({ url, label, key }) => (
                <a
                  key={key}
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.socialLink}
                  aria-label={label}
                >
                  <SocialIcon icon={key} />
                </a>
              ))}
            </div>
          </div>
        </div>
        <div className={styles.bottom}>
          <p className={styles.copyright}>{c.copyright}</p>
          <Link to="/admin" className={styles.adminLink}>الإدارة</Link>
        </div>
      </div>
    </footer>
  );
}

export default React.memo(Footer);
