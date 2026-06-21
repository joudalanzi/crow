/** Selectors for SEO tags that Helmet manages (must not duplicate prerendered tags). */
const UNMANAGED_SEO_SELECTORS = [
  'meta[name="description"]',
  'meta[name="keywords"]',
  'meta[name="robots"]',
  'link[rel="canonical"]',
  'meta[property^="og:"]',
  'meta[name^="twitter:"]',
  'script[type="application/ld+json"]',
];

/**
 * Remove SEO tags injected into index.html (Vite/build) that Helmet does not own.
 * Helmet only replaces nodes with data-rh; prerendered tags would otherwise stick
 * and show the first loaded page (usually home) for description/og/canonical.
 */
export function stripUnmanagedSeoTags() {
  if (typeof document === 'undefined') return;
  const head = document.head;
  if (!head) return;

  UNMANAGED_SEO_SELECTORS.forEach((selector) => {
    head.querySelectorAll(selector).forEach((el) => {
      if (!el.hasAttribute('data-rh')) {
        el.remove();
      }
    });
  });
}
