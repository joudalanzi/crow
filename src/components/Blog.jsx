import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useScrollReveal } from '../hooks/useScrollReveal';
import { useAppData } from '../context/AppDataContext';
import { DEFAULT_BLOG_SECTION } from '../constants/blogSection';
import styles from './Blog.module.css';

const GAP_PX = 20;

function useVisibleCount() {
  const [visible, setVisible] = useState(3);
  useEffect(() => {
    const update = () => {
      const w = window.innerWidth;
      if (w < 640) setVisible(1);
      else if (w < 1024) setVisible(2);
      else setVisible(3);
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);
  return visible;
}

function BlogCard({ article, readMoreLabel }) {
  return (
    <article className={styles.card} data-blog-card>
      <div className={styles.imageArea}>
        {article.image && (
          <img src={article.image} alt="" className={styles.cardImage} loading="lazy" decoding="async" />
        )}
      </div>
      <div className={styles.content}>
        {article.category ? <span className={styles.category}>{article.category}</span> : null}
        <h3 className={styles.cardTitle}>{article.title}</h3>
        {article.snippet ? <p className={styles.snippet}>{article.snippet}</p> : null}
        <div className={styles.meta}>
          {article.date ? <span className={styles.date}>{article.date}</span> : <span />}
          <Link to={`/blog/${article.id}`} className={styles.readMore}>{readMoreLabel}</Link>
        </div>
      </div>
    </article>
  );
}

function Blog() {
  const ref = useScrollReveal();
  const viewportRef = useRef(null);
  const { articles = [], blogSection } = useAppData();
  const section = blogSection || DEFAULT_BLOG_SECTION;
  const visible = useVisibleCount();
  const maxIndex = Math.max(0, articles.length - visible);
  const [index, setIndex] = useState(0);
  const [stepPx, setStepPx] = useState(0);

  useEffect(() => {
    if (index > maxIndex) setIndex(maxIndex);
  }, [index, maxIndex]);

  const measure = useCallback(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const card = vp.querySelector('[data-blog-card]');
    if (!card) return;
    setStepPx(card.getBoundingClientRect().width + GAP_PX);
  }, []);

  useEffect(() => {
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [measure, articles.length, visible]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    requestAnimationFrame(() => {
      el.querySelectorAll('.reveal:not(.visible)').forEach((node) => node.classList.add('visible'));
    });
  }, [articles.length, index]);

  const goPrev = () => setIndex((i) => (i <= 0 ? maxIndex : i - 1));
  const goNext = () => setIndex((i) => (i >= maxIndex ? 0 : i + 1));
  const canSlide = articles.length > visible;

  return (
    <section id="blog" className={styles.section} ref={ref}>
      <div className={styles.wrapper}>
        <h2 className={`${styles.title} reveal`}>{section.section_title}</h2>
        <p className={`${styles.subtitle} reveal`}>{section.section_subtitle}</p>

        {articles.length > 0 ? (
          <>
            <div className={styles.carouselWrap}>
              <div className={styles.carousel}>
                {canSlide && (
                  <button type="button" className={styles.arrow} onClick={goPrev} aria-label="السابق">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" aria-hidden>
                      <polyline points="15 18 9 12 15 6" />
                    </svg>
                  </button>
                )}

                <div className={styles.viewport} ref={viewportRef}>
                  <div
                    className={styles.track}
                    style={{
                      transform: stepPx ? `translate3d(${-index * stepPx}px, 0, 0)` : undefined,
                      '--visible': visible,
                    }}
                  >
                    {articles.map((a) => (
                      <BlogCard key={a.id} article={a} readMoreLabel={section.read_more} />
                    ))}
                  </div>
                </div>

                {canSlide && (
                  <button type="button" className={styles.arrow} onClick={goNext} aria-label="التالي">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" aria-hidden>
                      <polyline points="9 18 15 12 9 6" />
                    </svg>
                  </button>
                )}
              </div>

              {canSlide && (
                <div className={styles.dots} role="tablist" aria-label="شرائح المدونة">
                  {Array.from({ length: maxIndex + 1 }, (_, i) => (
                    <button
                      key={i}
                      type="button"
                      role="tab"
                      aria-selected={i === index}
                      aria-label={`الشريحة ${i + 1}`}
                      className={`${styles.dot} ${i === index ? styles.dotActive : ''}`}
                      onClick={() => setIndex(i)}
                    />
                  ))}
                </div>
              )}
            </div>
          </>
        ) : (
          <p className={styles.empty}>لا توجد مقالات حالياً. يمكن للإدارة إضافتها من لوحة التحكم.</p>
        )}
      </div>
    </section>
  );
}

export default React.memo(Blog);
