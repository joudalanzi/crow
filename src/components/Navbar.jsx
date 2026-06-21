import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAppData } from '../context/AppDataContext';
import { resolveBrandLogoSrc } from '../utils/brandLogo';
import { SEO_PATH_BY_PAGE_KEY } from '../constants/seoPages';
import styles from './Navbar.module.css';

const navLinks = [
  { id: 'hero', label: 'الرئيسية', to: SEO_PATH_BY_PAGE_KEY.home },
  { id: 'about', label: 'من نحن', to: SEO_PATH_BY_PAGE_KEY.about },
  { id: 'services', label: 'خدماتنا', to: SEO_PATH_BY_PAGE_KEY.services },
  { id: 'why-us', label: 'لماذا نحن', to: SEO_PATH_BY_PAGE_KEY['why-us'] },
  { id: 'blog', label: 'المدونة', to: SEO_PATH_BY_PAGE_KEY.blog },
  { id: 'contact', label: 'تواصل معنا', to: SEO_PATH_BY_PAGE_KEY.contact },
];

function Navbar() {
  const { homeHero, homeReady } = useAppData();
  const [logoError, setLogoError] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const logoSrc = resolveBrandLogoSrc(homeHero, { ready: homeReady });

  React.useEffect(() => {
    setLogoError(false);
  }, [logoSrc]);

  const isActive = (to) => {
    const path = location.pathname.replace(/\/+$/, '') || '/';
    const target = to.replace(/\/+$/, '') || '/';
    return path === target;
  };

  return (
    <header className={styles.header}>
      <nav className={styles.nav}>
        <Link to="/" className={styles.logo} onClick={() => setMenuOpen(false)}>
          {logoSrc && !logoError ? (
            <img
              src={logoSrc}
              alt=""
              className={styles.logoImg}
              decoding="async"
              onError={() => setLogoError(true)}
            />
          ) : logoError ? (
            <span className={`${styles.logoIcon} ${styles.logoFallback}`} aria-hidden>غ</span>
          ) : (
            <span className={styles.logoPlaceholder} aria-hidden />
          )}
          <span className={styles.logoText}>
            <span className={styles.logoTitle}>{homeHero?.brand}</span>
            <span className={styles.logoSubtitle}>{homeHero?.tagline}</span>
          </span>
        </Link>
        <ul className={`${styles.links} ${menuOpen ? styles.linksOpen : ''}`}>
          {navLinks.map(({ id, label, to }) => (
            <li key={id} className={styles.link}>
              <Link
                to={to}
                className={isActive(to) ? styles.linkActive : undefined}
                onClick={() => setMenuOpen(false)}
              >
                {label}
              </Link>
            </li>
          ))}
        </ul>
        <div className={styles.actions}>
          <Link to={SEO_PATH_BY_PAGE_KEY.contact} className={styles.cta} onClick={() => setMenuOpen(false)}>
            احجز فعاليتك
          </Link>
        </div>
        <button
          type="button"
          className={styles.menuToggle}
          aria-expanded={menuOpen}
          aria-label="القائمة"
          onClick={() => setMenuOpen(!menuOpen)}
        >
          <span />
          <span />
          <span />
        </button>
      </nav>
    </header>
  );
}

export default React.memo(Navbar);
