import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAppData } from '../context/AppDataContext';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import PublicSeoHead from '../components/PublicSeoHead';
import { DEFAULT_BLOG_SECTION } from '../constants/blogSection';
import styles from './BlogPage.module.css';

export default function BlogPage() {
  const { articles = [], blogSection, refreshBlogSectionFromAPI } = useAppData();
  const section = blogSection || DEFAULT_BLOG_SECTION;

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
    refreshBlogSectionFromAPI();
  }, [refreshBlogSectionFromAPI]);

  return (
    <>
      <PublicSeoHead />
      <Navbar />
      <main className={styles.main} dir="rtl">
        <div className={styles.wrapper}>
          <h1 className={styles.title}>{section.page_title}</h1>
          <p className={styles.subtitle}>{section.page_subtitle}</p>
          {articles.length === 0 ? (
            <p className={styles.empty}>لا توجد مقالات حالياً.</p>
          ) : (
            <div className={styles.articlesList}>
              {articles.map((a) => (
                <article key={a.id} className={styles.article}>
                  <Link to={`/blog/${a.id}`} className={styles.articleLink}>
                    {a.image && (
                      <div className={styles.articleImageWrap}>
                        <img src={a.image} alt="" className={styles.articleImage} loading="lazy" decoding="async" />
                      </div>
                    )}
                    <div className={styles.articleBody}>
                      {a.category ? <span className={styles.category}>{a.category}</span> : null}
                      <h2 className={styles.articleTitle}>{a.title}</h2>
                      <div className={styles.meta}>
                        {a.date ? <span className={styles.date}>{a.date}</span> : null}
                      </div>
                      {a.snippet ? <p className={styles.snippet}>{a.snippet}</p> : null}
                      <span className={styles.readMore}>{section.read_more || 'اقرأ المزيد'}</span>
                    </div>
                  </Link>
                </article>
              ))}
            </div>
          )}
          <p className={styles.back}>
            <Link to="/">← العودة للرئيسية</Link>
          </p>
        </div>
      </main>
      <Footer />
    </>
  );
}
