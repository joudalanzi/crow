import React, { useLayoutEffect, useMemo } from 'react';
import { Helmet } from 'react-helmet-async';
import { normalizeSeo } from '../utils/seoMeta';
import { stripUnmanagedSeoTags } from '../utils/seoDomCleanup';

/**
 * Renders SEO meta tags, Open Graph, Twitter cards, and JSON-LD.
 * Data comes from the public SEO API (AppDataContext / usePageSeo).
 */
export default function SeoHead({ seo, pageKey = 'home' }) {
  const meta = useMemo(
    () => normalizeSeo(seo, { pageKey }),
    [seo, pageKey],
  );

  const hasPageSeo = Boolean(seo?.page_key && seo.page_key === pageKey);

  useLayoutEffect(() => {
    if (!hasPageSeo) return;
    stripUnmanagedSeoTags();
    if (meta.title) {
      document.title = meta.title;
    }
  }, [hasPageSeo, pageKey, meta.title, meta.description, meta.canonical_url, meta.og_image_url]);

  return (
    <Helmet defer={false} prioritizeSeoTags>
      <html lang="ar" dir="rtl" />
      <title>{meta.title}</title>
      <meta name="description" content={meta.description} />
      <meta name="keywords" content={meta.keywords} />
      <meta name="robots" content={meta.robots} />
      <link rel="canonical" href={meta.canonical_url} />

      <meta property="og:type" content="website" />
      <meta property="og:locale" content="ar_SA" />
      <meta property="og:title" content={meta.title} />
      <meta property="og:description" content={meta.description} />
      <meta property="og:url" content={meta.canonical_url} />
      {meta.og_image_url ? <meta property="og:image" content={meta.og_image_url} /> : null}
      {meta.og_image_url ? <meta property="og:image:alt" content={meta.title} /> : null}
      <meta property="og:site_name" content={meta.site_name} />

      <meta name="twitter:card" content={meta.og_image_url ? 'summary_large_image' : 'summary'} />
      <meta name="twitter:title" content={meta.title} />
      <meta name="twitter:description" content={meta.description} />
      {meta.og_image_url ? <meta name="twitter:image" content={meta.og_image_url} /> : null}

      {meta.json_ld ? (
        <script type="application/ld+json">{JSON.stringify(meta.json_ld)}</script>
      ) : null}
    </Helmet>
  );
}
