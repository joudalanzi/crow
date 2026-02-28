import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { scrollToSection } from '../utils/scrollToSection';
import logo from '../../img1.apng.png';
import styles from './Navbar.module.css';

const navLinks = [
  { id: 'hero', label: 'الرئيسية' },
  { id: 'about', label: 'من نحن' },
  { id: 'services', label: 'خدماتنا' },
  { id: 'why-us', label: 'لماذا نحن' },
  { id: 'blog', label: 'المدونة' },
  { id: 'contact', label: 'تواصل معنا' },
];

function Navbar() {
  const [logoError, setLogoError] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const isHome = location.pathname === '/';

  return (
    <header className={styles.header}>
      <nav className={styles.nav}>
        <div className={styles.logo}>
          <img
            src={logo}
            alt=""
            className={styles.logoImg}
            decoding="async"
            onError={() => setLogoError(true)}
            style={logoError ? { display: 'none' } : undefined}
          />
          {logoError && <span className={`${styles.logoIcon} ${styles.logoFallback}`} aria-hidden>غ</span>}
          <span className={styles.logoText}>
            <span className={styles.logoTitle}>غراب</span>
            <span className={styles.logoSubtitle}>لتنظيم الفعاليات</span>
          </span>
        </div>
        <ul className={`${styles.links} ${menuOpen ? styles.linksOpen : ''}`}>
          {navLinks.map(({ id, label }) => (
            <li key={id} className={styles.link}>
              {isHome ? (
                <button type="button" onClick={() => { scrollToSection(id); setMenuOpen(false); }}>
                  {label}
                </button>
              ) : (
                <Link to="/" onClick={() => setMenuOpen(false)}>{label}</Link>
              )}
            </li>
          ))}
        </ul>
        <div className={styles.actions}>
          <button type="button" className={styles.cta} onClick={() => { scrollToSection('contact'); setMenuOpen(false); }}>
            احجز فعاليتك
          </button>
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
