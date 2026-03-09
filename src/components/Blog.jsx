import React from 'react';
import { Link } from 'react-router-dom';
import { useScrollReveal } from '../hooks/useScrollReveal';
import { useAppData } from '../context/AppDataContext';
import styles from './Blog.module.css';

function Blog() {
  const ref = useScrollReveal();
  const { articles = [] } = useAppData();

  return (
    <section id="blog" className={styles.section} ref={ref}>
      <div className={styles.wrapper}>
        <h2 className={`${styles.title} reveal`}>أحدث المقالات</h2>
        <p className={`${styles.subtitle} reveal`}>
          نشارككم رؤيتنا ونصائحنا في تنظيم الفعاليات والمؤتمرات.
        </p>
        {articles.length > 0 ? (
          <div className={styles.grid}>
            {articles.map((a) => (
              <article key={a.id} className={`${styles.card} reveal`}>
                <div className={styles.imageArea}>
                  {a.image && <img src={a.image} alt="" className={styles.cardImage} loading="eager" decoding="async" />}
                </div>
                <div className={styles.content}>
                  <span className={styles.category}>{a.category}</span>
                  <h3 className={styles.cardTitle}>{a.title}</h3>
                  <p className={styles.snippet}>{a.snippet}</p>
                  <div className={styles.meta}>
                    <span className={styles.date}>{a.date}</span>
                    <Link to="/blog" className={styles.readMore}>اقرأ المزيد</Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <p className={styles.empty}>لا توجد مقالات حالياً. يمكن للإدارة إضافتها من لوحة التحكم.</p>
        )}
      </div>
    </section>
  );
}

export default React.memo(Blog);
