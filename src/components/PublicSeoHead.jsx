import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { resolveSeoPageKeyFromLocation } from '../constants/seoPages';
import { usePageSeo } from '../hooks/useSeo';
import { publicApi } from '../utils/api';
import SeoHead from './SeoHead';

/**
 * Resolves page_key from the current URL and loads SEO independently per page.
 */
export default function PublicSeoHead({ seoOverride = null }) {
  const location = useLocation();
  const pageKey = resolveSeoPageKeyFromLocation(location.pathname, location.hash);
  const { seo: cachedSeo } = usePageSeo(pageKey);
  const [liveSeo, setLiveSeo] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setLiveSeo(null);

    publicApi
      .seoPage(pageKey)
      .then((res) => {
        if (!cancelled && res?.page_key === pageKey) {
          setLiveSeo(res);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [pageKey]);

  const resolvedSeo =
    seoOverride
    ?? (liveSeo?.page_key === pageKey ? liveSeo : null)
    ?? (cachedSeo?.page_key === pageKey ? cachedSeo : null);

  return (
    <SeoHead
      key={pageKey}
      pageKey={pageKey}
      seo={resolvedSeo}
    />
  );
}
