import React, { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Hero from '../components/Hero';
import AboutUs from '../components/AboutUs';
import Services from '../components/Services';
import WhyUs from '../components/WhyUs';
import Blog from '../components/Blog';
import Contact from '../components/Contact';
import Footer from '../components/Footer';
import PublicSeoHead from '../components/PublicSeoHead';
import {
  legacyHashToPath,
  SECTION_ID_BY_PATH,
} from '../constants/seoPages';
import { scrollToSection } from '../utils/scrollToSection';

export default function HomePage() {
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const legacyPath = legacyHashToPath(location.hash);
    if (location.pathname === '/' && legacyPath) {
      navigate(legacyPath, { replace: true });
    }
  }, [location.pathname, location.hash, navigate]);

  useEffect(() => {
    const path = location.pathname.replace(/\/+$/, '') || '/';
    const sectionId = SECTION_ID_BY_PATH[path];
    if (sectionId) {
      const timer = window.setTimeout(() => scrollToSection(sectionId), 50);
      return () => window.clearTimeout(timer);
    }
    if (path === '/') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [location.pathname, location.hash]);

  return (
    <>
      <PublicSeoHead />
      <Navbar />
      <main>
        <Hero />
        <AboutUs />
        <Services />
        <WhyUs />
        <Blog />
        <Contact />
      </main>
      <Footer />
    </>
  );
}
