import React, { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { useAppData } from '../context/AppDataContext';
import { publicApi } from '../utils/api';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import SeoHead from '../components/SeoHead';
import ArticleContent from '../components/ArticleContent';
import { resolveSeoPageKeyFromLocation } from '../constants/seoPages';
import { usePageSeo } from '../hooks/useSeo';
import styles from './BlogPage.module.css';

function mapPost(raw) {
  if (!raw || typeof raw !== 'object') return null;
  return {
    id: raw.id,
    title: raw.title || '',
    category: raw.category || '',
    date: raw.published_at
      ? new Date(raw.published_at).toLocaleDateString('ar-SA', { year: 'numeric', month: 'long', day: 'numeric' })
      : '',
    image: raw.image || '',
    snippet: raw.excerpt || raw.snippet || '',
    content: raw.content || '',
    slug: raw.slug || '',
  };
}

export default function BlogPostPage() {
  const { articleId } = useParams();
  const location = useLocation();
  const pageKey = resolveSeoPageKeyFromLocation(location.pathname);
  const { articles = [] } = useAppData();
  const { seo: blogSeo } = usePageSeo(pageKey);
  const [post, setPost] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [articleId]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setNotFound(false);

    const fromContext = articles.find(
      (a) => String(a.id) === String(articleId) || (a.slug && a.slug === articleId),
    );
    if (fromContext) {
      setPost(fromContext);
      setLoading(false);
      return undefined;
    }

    publicApi
      .blogPost(articleId)
      .then((res) => {
        if (cancelled) return;
        setPost(mapPost(res));
      })
      .catch(() => {
        if (cancelled) return;
        setPost(null);
        setNotFound(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [articleId, articles]);

  const postSeo = post
    ? {
        ...(blogSeo || {}),
        title: post.title ? `${post.title} | ${blogSeo?.title || 'المدونة'}` : blogSeo?.title,
        description: post.snippet || post.content?.slice(0, 160) || blogSeo?.description,
        og_image_url: post.image || blogSeo?.og_image_url,
      }
    : blogSeo;

  return (
    <>
      <SeoHead key={pageKey} seo={postSeo} pageKey={pageKey} />
      <Navbar />
      <main className={styles.main} dir="rtl">
        <div className={styles.wrapper}>
          {loading ? (
            <p className={styles.empty}>جاري تحميل المقال…</p>
          ) : notFound || !post ? (
            <>
              <p className={styles.empty}>المقال غير موجود.</p>
              <p className={styles.back}>
                <Link to="/blog">← العودة للمدونة</Link>
              </p>
            </>
          ) : (
            <>
              <article className={styles.article}>
                {post.image && (
                  <div className={styles.articleImageWrap}>
                    <img src={post.image} alt="" className={styles.articleImage} loading="eager" decoding="async" />
                  </div>
                )}
                <div className={styles.articleBody}>
                  {post.category ? <span className={styles.category}>{post.category}</span> : null}
                  <h1 className={styles.articleTitle}>{post.title}</h1>
                  {post.date ? (
                    <div className={styles.meta}>
                      <span className={styles.date}>{post.date}</span>
                    </div>
                  ) : null}
                  {post.snippet ? <p className={styles.snippet}>{post.snippet}</p> : null}
                  {post.content ? (
                    <ArticleContent content={post.content} className={styles.content} />
                  ) : (
                    <p className={styles.placeholder}>محتوى المقال سيظهر هنا بعد إضافته من لوحة الإدارة.</p>
                  )}
                </div>
              </article>
              <p className={styles.back}>
                <Link to="/blog">← العودة للمدونة</Link>
              </p>
            </>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}
