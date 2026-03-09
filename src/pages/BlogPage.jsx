import React from 'react';
import { Link } from 'react-router-dom';
import { useAppData } from '../context/AppDataContext';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import styles from './BlogPage.module.css';

export default function BlogPage() {
  const { articles = [] } = useAppData();

  return (
    <>
      <Navbar />
      <main className={styles.main} dir="rtl">
        <div className={styles.wrapper}>
          <h1 className={styles.title}>المدونة</h1>
          <p className={styles.subtitle}>
            نشارككم رؤيتنا ونصائحنا في تنظيم الفعاليات والمؤتمرات.
          </p>
          {articles.length === 0 ? (
            <p className={styles.empty}>لا توجد مقالات حالياً.</p>
          ) : (
            <div className={styles.articlesList}>
              {articles.map((a) => (
                <article key={a.id} id={`article-${a.id}`} className={styles.article}>
                  {a.image && (
                    <div className={styles.articleImageWrap}>
                      <img src={a.image} alt="" className={styles.articleImage} loading="eager" decoding="async" />
                    </div>
                  )}
                  <div className={styles.articleBody}>
                    <span className={styles.category}>{a.category}</span>
                    <h2 className={styles.articleTitle}>{a.title}</h2>
                    <div className={styles.meta}>
                      <span className={styles.date}>{a.date}</span>
                    </div>
                    <p className={styles.snippet}>{a.snippet}</p>
                    {a.content && (
                      <div className={styles.content}>
                        {a.content.split('\n').map((para, i) => (
                          para.trim() ? <p key={i}>{para}</p> : <br key={i} />
                        ))}
                      </div>
                    )}
                    {!a.content && (
                      <p className={styles.placeholder}>محتوى المقال سيظهر هنا بعد إضافته من لوحة الإدارة.</p>
                    )}
                  </div>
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
