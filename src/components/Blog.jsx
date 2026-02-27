import React from 'react';
import { useScrollReveal } from '../hooks/useScrollReveal';
import styles from './Blog.module.css';

const articles = [
  { id: 1, title: 'كيف تختار منظم فعاليات ناجح', category: 'نصائح', date: '٢٠٢٤', image: '/capture/_OAL3729.JPG', snippet: 'نصائح عملية لاختيار شريكك في تنظيم فعاليتك القادمة.' },
  { id: 2, title: 'أهمية التصوير الاحترافي في الفعاليات', category: 'تصوير', date: '٢٠٢٤', image: '/capture/_OAL3723.JPG', snippet: 'لماذا التوثيق البصري جزء أساسي من نجاح أي فعالية.' },
  { id: 3, title: 'من المؤتمر إلى النجاح', category: 'مؤتمرات', date: '٢٠٢٤', image: '/capture/_OAL3750.JPG', snippet: 'خطوات تنظيم مؤتمر يترك أثراً إيجابياً على الحضور.' },
];

function Blog() {
  const ref = useScrollReveal();

  return (
    <section id="blog" className={styles.section} ref={ref}>
      <div className={styles.wrapper}>
        <h2 className={`${styles.title} reveal`}>أحدث المقالات</h2>
        <p className={`${styles.subtitle} reveal`}>
          نشارككم رؤيتنا ونصائحنا في تنظيم الفعاليات والمؤتمرات.
        </p>
        <div className={styles.grid}>
          {articles.map((a) => (
            <article key={a.id} className={`${styles.card} reveal`}>
              <div className={styles.imageArea}>
                <img src={a.image} alt="" className={styles.cardImage} loading="lazy" decoding="async" />
              </div>
              <div className={styles.content}>
                <span className={styles.category}>{a.category}</span>
                <h3 className={styles.cardTitle}>{a.title}</h3>
                <p className={styles.snippet}>{a.snippet}</p>
                <div className={styles.meta}>
                  <span className={styles.date}>{a.date}</span>
                  <button type="button" className={styles.readMore}>اقرأ المزيد</button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

export default React.memo(Blog);
