import { storagePublicUrl } from './api';
import { isImagePath } from './uploadValidation';
import {
  SEO_DEFAULTS,
  resolveSeoPageKey,
  buildSeoMetaHtml as buildSeoMetaHtmlCore,
} from '../../shared/seoMetaCore.mjs';
import { CANONICAL_PATH_BY_PAGE_KEY } from '../constants/seoPages';

export { SEO_DEFAULTS, resolveSeoPageKey };

export function getSiteOrigin(fallback = 'http://localhost:5173') {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin.replace(/\/+$/, '');
  }
  const fromEnv = import.meta.env.VITE_FRONTEND_URL || import.meta.env.VITE_SITE_URL;
  return String(fromEnv || fallback).replace(/\/+$/, '');
}

function isLocalHostname(hostname) {
  return /^(localhost|127\.0\.0\.1)$/i.test(hostname || '');
}

/**
 * When the API was built with FRONTEND_URL=localhost but the site runs on a real domain,
 * rewrite canonical / og URLs to the current production origin.
 */
export function rewriteDevOriginUrl(url, siteOrigin) {
  if (!url || !siteOrigin) return url;
  try {
    const parsed = new URL(url);
    const site = new URL(siteOrigin.endsWith('/') ? siteOrigin : `${siteOrigin}/`);
    if (!isLocalHostname(parsed.hostname) || isLocalHostname(site.hostname)) return url;
    parsed.protocol = site.protocol;
    parsed.hostname = site.hostname;
    parsed.port = site.port;
    return parsed.href;
  } catch {
    return url;
  }
}

function rewriteJsonLdOrigins(jsonLd, siteOrigin) {
  if (!jsonLd || !siteOrigin) return jsonLd;
  try {
    const site = new URL(siteOrigin.endsWith('/') ? siteOrigin : `${siteOrigin}/`);
    if (isLocalHostname(site.hostname)) return jsonLd;
    const raw = JSON.stringify(jsonLd);
    const rewritten = raw
      .replace(/https?:\/\/localhost(?::\d+)?/gi, site.origin)
      .replace(/https?:\/\/127\.0\.0\.1(?::\d+)?/gi, site.origin);
    return JSON.parse(rewritten);
  } catch {
    return jsonLd;
  }
}

/** Turn API/storage paths into absolute URLs for canonical & OG tags */
export function absolutePublicUrl(url, origin) {
  if (!url) return '';
  const trimmed = String(url).trim();
  if (!trimmed || trimmed.startsWith('data:')) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;

  const resolved = storagePublicUrl(trimmed);
  if (/^https?:\/\//i.test(resolved)) return resolved;

  const base = String(origin || getSiteOrigin()).replace(/\/+$/, '');
  const path = resolved.startsWith('/') ? resolved : `/${resolved}`;
  return `${base}${path}`;
}

/**
 * Normalize SEO payload from API (or defaults) for react-helmet-async.
 */
export function normalizeSeo(seo, { pageKey = 'home', origin } = {}) {
  const base = origin || getSiteOrigin();
  const useHomeDefaults = pageKey === 'home';
  const title = seo?.title || (useHomeDefaults ? SEO_DEFAULTS.title : '');
  const description = seo?.description || (useHomeDefaults ? SEO_DEFAULTS.description : '');
  const keywords = seo?.keywords || (useHomeDefaults ? SEO_DEFAULTS.keywords : '');
  const robots = seo?.robots || SEO_DEFAULTS.robots;
  const pathFallback = CANONICAL_PATH_BY_PAGE_KEY[pageKey] || '/';
  const canonicalRaw = seo?.canonical_url || `${base}${pathFallback}`;
  const canonical = rewriteDevOriginUrl(absolutePublicUrl(canonicalRaw, base) || canonicalRaw, base);
  const ogImageRaw = seo?.og_image_url || seo?.og_image || '';
  const ogImageCandidate = rewriteDevOriginUrl(absolutePublicUrl(ogImageRaw, base), base);
  const ogImage = ogImageCandidate && isImagePath(ogImageCandidate) ? ogImageCandidate : '';
  const jsonLd = rewriteJsonLdOrigins(seo?.json_ld || null, base);

  return {
    title,
    description,
    keywords,
    robots,
    canonical_url: canonical,
    og_image_url: ogImage,
    json_ld: jsonLd,
    site_name: SEO_DEFAULTS.site_name,
  };
}

/** Re-export for tooling that shares the same HTML output as view-source injection */
export function buildSeoMetaHtml(seo, options = {}) {
  const normalized = normalizeSeo(seo, options);
  return buildSeoMetaHtmlCore(normalized, options);
}
