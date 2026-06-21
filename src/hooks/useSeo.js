import { useMemo } from 'react';
import { useAppData } from '../context/AppDataContext';

/**
 * Returns SEO for a single page_key only — never bleeds from other pages.
 */
export function usePageSeo(pageKey) {
  const { seoByPage = {}, seoReady } = useAppData();
  const row = seoByPage[pageKey] ?? null;
  const seo = row?.page_key === pageKey ? row : null;

  return useMemo(
    () => ({
      seo,
      ready: seoReady,
      pageKey,
    }),
    [seo, seoReady, pageKey],
  );
}
